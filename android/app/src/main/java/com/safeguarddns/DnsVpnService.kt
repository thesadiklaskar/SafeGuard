package com.safeguarddns

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import android.util.Log
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.security.SecureRandom
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

class DnsVpnService : VpnService() {
    @Volatile private var tunnel: ParcelFileDescriptor? = null
    @Volatile private var tunnelRunning = false
    private val stopping = AtomicBoolean(false)
    private val writeLock = Any()
    private var packetWriter: FileOutputStream? = null
    private var packetReader: FileInputStream? = null
    private val tcpSessions = ConcurrentHashMap<String, TcpSession>()
    private val workers = ThreadPoolExecutor(
        2, 2, 30, TimeUnit.SECONDS,
        LinkedBlockingQueue(64)
    )

    override fun onCreate() {
        super.onCreate()
        instance = this
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopTunnel()
            stopSelf()
            return START_NOT_STICKY
        }
        // Android 14+ only allows systemExempted for an active VPN. Establish
        // the TUN interface first, then promote this already-active VPN service.
        if (tunnelRunning) return START_STICKY
        if (!startTunnel()) {
            stopTunnel()
            stopSelf(startId)
            return START_NOT_STICKY
        }
        try {
            promoteToForeground()
        } catch (error: RuntimeException) {
            Log.e(TAG, "Could not promote the active VPN to foreground.", error)
            stopTunnel()
            stopSelf(startId)
            return START_NOT_STICKY
        }
        startPacketReader()
        return START_STICKY
    }

    override fun onRevoke() {
        stopTunnel()
        stopSelf()
        super.onRevoke()
    }

    override fun onDestroy() {
        stopTunnel()
        super.onDestroy()
    }

    private fun promoteToForeground() {
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "DNS protection",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Shows when SafeGuard DNS filtering is active."
                setShowBadge(false)
            }
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }
        return builder
            .setSmallIcon(android.R.drawable.ic_lock_lock)
            .setContentTitle("SafeGuard DNS is active")
            .setContentText("Filtering Android system DNS with Control D Family")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .build()
    }

    @Synchronized
    private fun startTunnel(): Boolean {
        if (tunnel != null) return true
        stopping.set(false)
        return try {
            val descriptor = Builder()
                .setSession("SafeGuard DNS")
                .setMtu(1500)
                .addAddress(TUN_ADDRESS, 32)
                .addDnsServer(DNS_GATEWAY)
                .addRoute(DNS_GATEWAY, 32)
                .establish()

            if (descriptor == null) {
                false
            } else {
                tunnel = descriptor
                packetReader = FileInputStream(descriptor.fileDescriptor)
                packetWriter = FileOutputStream(descriptor.fileDescriptor)
                true
            }
        } catch (error: Exception) {
            Log.e(TAG, "Could not establish the local DNS tunnel.", error)
            false
        }
    }

    @Synchronized
    private fun startPacketReader() {
        if (tunnel == null || tunnelRunning) return
        tunnelRunning = true
        instance = this
        Thread({ readPackets() }, "safeguard-tun-reader").start()
    }

    private fun readPackets() {
        val buffer = ByteArray(32767)
        try {
            while (!stopping.get()) {
                val count = packetReader?.read(buffer) ?: break
                if (count <= 0) continue
                processPacket(buffer.copyOf(count))
            }
        } catch (_: IOException) {
            // Closing the TUN descriptor interrupts the blocking read during stop/revoke.
        } finally {
            tunnelRunning = false
        }
    }

    private fun processPacket(packet: ByteArray) {
        if (packet.size < 20) return
        val version = (packet[0].toInt() ushr 4) and 0x0f
        if (version != 4) return
        val ipHeaderLength = (packet[0].toInt() and 0x0f) * 4
        if (ipHeaderLength < 20 || packet.size < ipHeaderLength + 8) return
        val totalLength = u16(packet, 2).coerceAtMost(packet.size)
        if (totalLength < ipHeaderLength) return
        val fragment = u16(packet, 6)
        if ((fragment and 0x3fff) != 0) return
        if (!packet.copyOfRange(16, 20).contentEquals(DNS_GATEWAY_BYTES)) return

        when (packet[9].toInt() and 0xff) {
            IPPROTO_UDP -> {
                if (totalLength < ipHeaderLength + 8) return
                val sourcePort = u16(packet, ipHeaderLength)
                val destinationPort = u16(packet, ipHeaderLength + 2)
                if (destinationPort != DNS_PORT) return
                val udpLength = u16(packet, ipHeaderLength + 4)
                if (udpLength < 8 || ipHeaderLength + udpLength > totalLength) return
                val query = packet.copyOfRange(ipHeaderLength + 8, ipHeaderLength + udpLength)
                val sourceIp = packet.copyOfRange(12, 16)
                submitWork {
                    val response = queryUpstreamUdp(query) ?: servFail(query)
                    val domain = dnsQuestionName(query)
                    if (isBlockedResponse(response)) {
                        BlockedEventsDbHelper.get(this).recordBlocked(domain)
                    }
                    writePacket(buildUdpPacket(DNS_GATEWAY_BYTES, sourceIp, DNS_PORT, sourcePort, response))
                }
            }
            IPPROTO_TCP -> processTcp(packet, ipHeaderLength, totalLength)
        }
    }

    private fun submitWork(block: () -> Unit) {
        try {
            workers.execute(block)
        } catch (_: Exception) {
            // A bounded queue prevents unbounded memory growth during bursts.
        }
    }

    private fun processTcp(packet: ByteArray, ipHeaderLength: Int, totalLength: Int) {
        val tcpOffset = ipHeaderLength
        if (totalLength < tcpOffset + 20) return
        val sourcePort = u16(packet, tcpOffset)
        val destinationPort = u16(packet, tcpOffset + 2)
        if (destinationPort != DNS_PORT) return
        val sequence = u32(packet, tcpOffset + 4)
        val flags = packet[tcpOffset + 13].toInt() and 0xff
        val tcpHeaderLength = ((packet[tcpOffset + 12].toInt() ushr 4) and 0x0f) * 4
        if (tcpHeaderLength < 20 || totalLength < tcpOffset + tcpHeaderLength) return
        val payload = packet.copyOfRange(tcpOffset + tcpHeaderLength, totalLength)
        val sourceIp = packet.copyOfRange(12, 16)
        val key = sourceIp.joinToString(".") { (it.toInt() and 0xff).toString() } + ":$sourcePort"
        val now = System.currentTimeMillis()
        tcpSessions.entries.removeAll { now - it.value.lastTouched > TCP_SESSION_TTL_MS }

        if ((flags and TCP_SYN) != 0) {
            val session = tcpSessions[key] ?: TcpSession(
                key = key,
                clientIp = sourceIp,
                clientPort = sourcePort,
                clientNext = (sequence + 1L) and 0xffffffffL,
                serverNext = (SecureRandom().nextInt().toLong() and 0xffffffffL) + 1L,
                lastTouched = now
            ).also { tcpSessions[key] = it }
            session.lastTouched = now
            val serverInitial = (session.serverNext - 1L) and 0xffffffffL
            writePacket(buildTcpPacket(session, serverInitial, session.clientNext, TCP_SYN or TCP_ACK, byteArrayOf()))
            return
        }

        val session = tcpSessions[key] ?: return
        synchronized(session) {
            session.lastTouched = now
            if (payload.isNotEmpty()) {
                if (sequence == session.clientNext) {
                    session.queryBytes.write(payload)
                    session.clientNext = (session.clientNext + payload.size) and 0xffffffffL
                }
                writePacket(buildTcpPacket(session, session.serverNext, session.clientNext, TCP_ACK, byteArrayOf()))
                maybeForwardTcpQuery(session)
            }
            if ((flags and TCP_FIN) != 0) {
                session.clientNext = (session.clientNext + 1L) and 0xffffffffL
                writePacket(buildTcpPacket(session, session.serverNext, session.clientNext, TCP_ACK, byteArrayOf()))
                if (session.responseSent) tcpSessions.remove(key)
            }
            if ((flags and TCP_RST) != 0) tcpSessions.remove(key)
        }
    }

    private fun maybeForwardTcpQuery(session: TcpSession) {
        if (session.upstreamStarted) return
        val bytes = session.queryBytes.toByteArray()
        if (bytes.size < 2) return
        val expected = u16(bytes, 0)
        if (expected <= 0 || bytes.size < expected + 2) return
        val query = bytes.copyOfRange(2, expected + 2)
        session.upstreamStarted = true
        submitWork {
            val dnsResponse = queryUpstreamTcp(query) ?: servFail(query)
            val domain = dnsQuestionName(query)
            if (isBlockedResponse(dnsResponse)) {
                BlockedEventsDbHelper.get(this).recordBlocked(domain)
            }
            val framed = byteArrayOf(
                ((dnsResponse.size ushr 8) and 0xff).toByte(),
                (dnsResponse.size and 0xff).toByte()
            ) + dnsResponse
            synchronized(session) {
                if (tcpSessions[session.key] !== session) return@synchronized
                writePacket(
                    buildTcpPacket(
                        session,
                        session.serverNext,
                        session.clientNext,
                        TCP_PSH or TCP_ACK or TCP_FIN,
                        framed
                    )
                )
                session.serverNext = (session.serverNext + framed.size + 1L) and 0xffffffffL
                session.responseSent = true
                session.lastTouched = System.currentTimeMillis()
            }
        }
    }

    private fun queryUpstreamUdp(query: ByteArray): ByteArray? {
        for (server in DNS_UPSTREAMS) {
            try {
                DatagramSocket().use { socket ->
                    if (!protect(socket)) throw IOException("Unable to protect DNS socket from VPN loop")
                    socket.soTimeout = UPSTREAM_TIMEOUT_MS
                    socket.connect(InetAddress.getByName(server), DNS_PORT)
                    socket.send(DatagramPacket(query, query.size))
                    val buffer = ByteArray(4096)
                    val reply = DatagramPacket(buffer, buffer.size)
                    socket.receive(reply)
                    if (reply.length >= 12) return reply.data.copyOf(reply.length)
                }
            } catch (_: Exception) {
                // Try the secondary Control D resolver.
            }
        }
        return null
    }

    private fun queryUpstreamTcp(query: ByteArray): ByteArray? {
        for (server in DNS_UPSTREAMS) {
            try {
                Socket().use { socket ->
                    if (!protect(socket)) throw IOException("Unable to protect DNS socket from VPN loop")
                    socket.connect(InetSocketAddress(InetAddress.getByName(server), DNS_PORT), 2500)
                    socket.soTimeout = 4500
                    val output = DataOutputStream(socket.getOutputStream())
                    output.writeShort(query.size)
                    output.write(query)
                    output.flush()
                    val input = DataInputStream(socket.getInputStream())
                    val responseLength = input.readUnsignedShort()
                    if (responseLength in 12..65535) {
                        val result = ByteArray(responseLength)
                        input.readFully(result)
                        return result
                    }
                }
            } catch (_: Exception) {
                // Try the secondary Control D resolver.
            }
        }
        return null
    }

    private fun writePacket(packet: ByteArray) {
        synchronized(writeLock) {
            try {
                packetWriter?.write(packet)
                packetWriter?.flush()
            } catch (_: IOException) {
                // The VPN may be revoked while an upstream lookup is completing.
            }
        }
    }

    private fun stopTunnel() {
        if (!stopping.compareAndSet(false, true)) return
        tunnelRunning = false
        synchronized(writeLock) {
            try { packetReader?.close() } catch (_: Exception) {}
            try { packetWriter?.close() } catch (_: Exception) {}
            try { tunnel?.close() } catch (_: Exception) {}
            packetReader = null
            packetWriter = null
            tunnel = null
        }
        tcpSessions.clear()
        workers.shutdownNow()
        instance = null
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
    }

    private fun buildUdpPacket(
        sourceIp: ByteArray,
        destinationIp: ByteArray,
        sourcePort: Int,
        destinationPort: Int,
        payload: ByteArray
    ): ByteArray {
        val packet = ByteArray(20 + 8 + payload.size)
        packet[0] = 0x45
        putU16(packet, 2, packet.size)
        putU16(packet, 4, SecureRandom().nextInt(0xffff))
        putU16(packet, 6, 0x4000)
        packet[8] = 64
        packet[9] = IPPROTO_UDP.toByte()
        sourceIp.copyInto(packet, 12)
        destinationIp.copyInto(packet, 16)
        putU16(packet, 20, sourcePort)
        putU16(packet, 22, destinationPort)
        putU16(packet, 24, 8 + payload.size)
        payload.copyInto(packet, 28)
        putU16(packet, 10, checksum(packet, 0, 20))
        return packet
    }

    private fun buildTcpPacket(
        session: TcpSession,
        sequence: Long,
        acknowledgement: Long,
        flags: Int,
        payload: ByteArray
    ): ByteArray {
        val packet = ByteArray(40 + payload.size)
        packet[0] = 0x45
        putU16(packet, 2, packet.size)
        putU16(packet, 4, SecureRandom().nextInt(0xffff))
        putU16(packet, 6, 0x4000)
        packet[8] = 64
        packet[9] = IPPROTO_TCP.toByte()
        DNS_GATEWAY_BYTES.copyInto(packet, 12)
        session.clientIp.copyInto(packet, 16)
        putU16(packet, 20, DNS_PORT)
        putU16(packet, 22, session.clientPort)
        putU32(packet, 24, sequence)
        putU32(packet, 28, acknowledgement)
        packet[32] = 0x50
        packet[33] = flags.toByte()
        putU16(packet, 34, 65535)
        payload.copyInto(packet, 40)
        val segment = packet.copyOfRange(20, packet.size)
        val pseudo = ByteArray(12 + segment.size)
        DNS_GATEWAY_BYTES.copyInto(pseudo, 0)
        session.clientIp.copyInto(pseudo, 4)
        pseudo[9] = IPPROTO_TCP.toByte()
        putU16(pseudo, 10, segment.size)
        segment.copyInto(pseudo, 12)
        putU16(packet, 36, checksum(pseudo, 0, pseudo.size))
        putU16(packet, 10, checksum(packet, 0, 20))
        return packet
    }

    private fun checksum(buffer: ByteArray, offset: Int, length: Int): Int {
        var sum = 0L
        var index = offset
        val end = offset + length
        while (index + 1 < end) {
            sum += ((buffer[index].toInt() and 0xff) shl 8) or (buffer[index + 1].toInt() and 0xff)
            index += 2
        }
        if (index < end) sum += (buffer[index].toInt() and 0xff) shl 8
        while ((sum ushr 16) != 0L) sum = (sum and 0xffffL) + (sum ushr 16)
        return sum.inv().toInt() and 0xffff
    }

    private fun dnsQuestionName(message: ByteArray): String {
        if (message.size < 13) return "unknown"
        val labels = ArrayList<String>()
        var offset = 12
        while (offset < message.size) {
            val length = message[offset].toInt() and 0xff
            offset++
            if (length == 0) break
            if ((length and 0xc0) != 0 || offset + length > message.size) return "unknown"
            labels.add(String(message, offset, length, Charsets.US_ASCII))
            offset += length
        }
        return labels.joinToString(".").lowercase().ifBlank { "unknown" }
    }

    private fun isBlockedResponse(message: ByteArray): Boolean {
        if (message.size < 12) return false
        val flags = u16(message, 2)
        val responseCode = flags and 0x000f
        if ((flags and 0x8000) == 0) return false
        if (responseCode == 3) return true
        var offset = 12
        val questionCount = u16(message, 4)
        val answerCount = u16(message, 6)
        repeat(questionCount) {
            offset = skipDnsName(message, offset) + 4
            if (offset > message.size) return false
        }
        repeat(answerCount) {
            offset = skipDnsName(message, offset)
            if (offset + 10 > message.size) return false
            val type = u16(message, offset)
            val dataLength = u16(message, offset + 8)
            offset += 10
            if (offset + dataLength > message.size) return false
            if (type == 1 && dataLength == 4 &&
                message[offset].toInt() == 0 &&
                message[offset + 1].toInt() == 0 &&
                message[offset + 2].toInt() == 0 &&
                message[offset + 3].toInt() == 0
            ) return true
            offset += dataLength
        }
        return false
    }

    private fun skipDnsName(message: ByteArray, start: Int): Int {
        var offset = start
        while (offset < message.size) {
            val size = message[offset].toInt() and 0xff
            if (size == 0) return offset + 1
            if ((size and 0xc0) == 0xc0) return minOf(offset + 2, message.size)
            offset += size + 1
        }
        return message.size
    }

    private fun servFail(query: ByteArray): ByteArray {
        if (query.size < 12) return ByteArray(12)
        return query.copyOf().apply {
            this[2] = 0x81.toByte()
            this[3] = 0x82.toByte()
            putU16(this, 6, 0)
            putU16(this, 8, 0)
            putU16(this, 10, 0)
        }
    }

    private fun createDnsQuery(domain: String): ByteArray {
        val output = ByteArrayOutputStream()
        val id = SecureRandom().nextInt(0xffff)
        output.write((id ushr 8) and 0xff)
        output.write(id and 0xff)
        output.write(0x01)
        output.write(0x00)
        output.write(0x00); output.write(0x01)
        output.write(0x00); output.write(0x00)
        output.write(0x00); output.write(0x00)
        output.write(0x00); output.write(0x00)
        domain.split(".").forEach { label ->
            val bytes = label.toByteArray(Charsets.US_ASCII)
            output.write(bytes.size)
            output.write(bytes)
        }
        output.write(0)
        output.write(0); output.write(1)
        output.write(0); output.write(1)
        return output.toByteArray()
    }

    private data class TcpSession(
        val key: String,
        val clientIp: ByteArray,
        val clientPort: Int,
        var clientNext: Long,
        var serverNext: Long,
        var lastTouched: Long,
        val queryBytes: ByteArrayOutputStream = ByteArrayOutputStream(),
        var upstreamStarted: Boolean = false,
        var responseSent: Boolean = false
    )

    companion object {
        const val ACTION_START = "com.safeguarddns.action.START"
        const val ACTION_STOP = "com.safeguarddns.action.STOP"
        private const val TAG = "SafeGuardDns"
        private const val CHANNEL_ID = "safeguard_dns"
        private const val NOTIFICATION_ID = 3401
        private const val DNS_GATEWAY = "10.0.0.1"
        private const val TUN_ADDRESS = "10.0.0.2"
        private const val DNS_PORT = 53
        private const val IPPROTO_UDP = 17
        private const val IPPROTO_TCP = 6
        private const val TCP_FIN = 0x01
        private const val TCP_SYN = 0x02
        private const val TCP_RST = 0x04
        private const val TCP_PSH = 0x08
        private const val TCP_ACK = 0x10
        private const val UPSTREAM_TIMEOUT_MS = 2500
        private const val TCP_SESSION_TTL_MS = 60_000L
        private val DNS_GATEWAY_BYTES = byteArrayOf(10, 0, 0, 1)
        private val DNS_UPSTREAMS = listOf("76.76.2.4", "76.76.10.4")
        @Volatile private var instance: DnsVpnService? = null

        fun isRunning(): Boolean = instance?.tunnelRunning == true

        fun verifyFamilyFilter(): Pair<Boolean, String> {
            val service = instance
                ?: return Pair(false, "Activate the local VPN before running verification.")
            if (!service.tunnelRunning) {
                return Pair(false, "The local DNS tunnel is not active.")
            }
            val response = service.queryUpstreamUdp(service.createDnsQuery("pornhub.com"))
                ?: return Pair(false, "Control D did not answer the DNS probe. Check your network.")
            return if (service.isBlockedResponse(response)) {
                Pair(true, "The VPN is active and the Control D Family resolver blocked the adult-domain test.")
            } else {
                Pair(false, "The resolver replied, but the adult-domain test was not blocked. Filtering could not be confirmed.")
            }
        }

        private fun u16(bytes: ByteArray, offset: Int): Int =
            ((bytes[offset].toInt() and 0xff) shl 8) or (bytes[offset + 1].toInt() and 0xff)

        private fun u32(bytes: ByteArray, offset: Int): Long =
            ((bytes[offset].toLong() and 0xff) shl 24) or
                ((bytes[offset + 1].toLong() and 0xff) shl 16) or
                ((bytes[offset + 2].toLong() and 0xff) shl 8) or
                (bytes[offset + 3].toLong() and 0xff)

        private fun putU16(bytes: ByteArray, offset: Int, value: Int) {
            bytes[offset] = ((value ushr 8) and 0xff).toByte()
            bytes[offset + 1] = (value and 0xff).toByte()
        }

        private fun putU32(bytes: ByteArray, offset: Int, value: Long) {
            bytes[offset] = ((value ushr 24) and 0xff).toByte()
            bytes[offset + 1] = ((value ushr 16) and 0xff).toByte()
            bytes[offset + 2] = ((value ushr 8) and 0xff).toByte()
            bytes[offset + 3] = (value and 0xff).toByte()
        }
    }

    private fun u16(bytes: ByteArray, offset: Int): Int = Companion.u16(bytes, offset)
    private fun u32(bytes: ByteArray, offset: Int): Long = Companion.u32(bytes, offset)
    private fun putU16(bytes: ByteArray, offset: Int, value: Int) = Companion.putU16(bytes, offset, value)
}
