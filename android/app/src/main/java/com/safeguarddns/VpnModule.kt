package com.safeguarddns

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.VpnService
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.util.concurrent.Executors

class VpnModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context) {

    private val worker = Executors.newSingleThreadExecutor()
    private var pendingStartPromise: Promise? = null

    private val activityListener = object : BaseActivityEventListener() {
        override fun onActivityResult(
            activity: android.app.Activity,
            requestCode: Int,
            resultCode: Int,
            data: Intent?
        ) {
            if (requestCode != VPN_REQUEST_CODE) return
            val promise = pendingStartPromise
            pendingStartPromise = null
            if (resultCode == android.app.Activity.RESULT_OK) {
                startVpnService(promise)
            } else {
                promise?.resolve(false)
            }
        }
    }

    init {
        context.addActivityEventListener(activityListener)
    }

    override fun getName(): String = "SafeGuardVpn"

    @ReactMethod
    fun startProtection(promise: Promise) {
        if (pendingStartPromise != null) {
            promise.reject("VPN_REQUEST_PENDING", "A VPN permission request is already in progress.")
            return
        }
        val prepareIntent = VpnService.prepare(context)
        if (prepareIntent == null) {
            startVpnService(promise)
            return
        }
        val activity = currentActivity
        if (activity == null) {
            promise.reject("NO_ACTIVITY", "The activity is not available to request VPN permission.")
            return
        }
        pendingStartPromise = promise
        try {
            activity.startActivityForResult(prepareIntent, VPN_REQUEST_CODE)
        } catch (error: Exception) {
            pendingStartPromise = null
            promise.reject("VPN_PERMISSION_ERROR", error.message, error)
        }
    }

    private fun startVpnService(promise: Promise?) {
        try {
            val intent = Intent(context, DnsVpnService::class.java).setAction(DnsVpnService.ACTION_START)
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
            worker.execute {
                var started = false
                for (attempt in 0 until 40) {
                    if (DnsVpnService.isRunning()) {
                        started = true
                        break
                    }
                    Thread.sleep(100)
                }
                promise?.resolve(started)
            }
        } catch (error: Exception) {
            promise?.reject("VPN_START_FAILED", error.message, error)
        }
    }

    @ReactMethod
    fun stopProtection(promise: Promise) {
        try {
            context.startService(
                Intent(context, DnsVpnService::class.java).setAction(DnsVpnService.ACTION_STOP)
            )
            promise.resolve(true)
        } catch (error: Exception) {
            promise.reject("VPN_STOP_FAILED", error.message, error)
        }
    }

    @ReactMethod
    fun isProtectionActive(promise: Promise) {
        promise.resolve(DnsVpnService.isRunning())
    }

    @ReactMethod
    fun verifyProtection(promise: Promise) {
        worker.execute {
            try {
                val result = DnsVpnService.verifyFamilyFilter()
                val map = Arguments.createMap().apply {
                    putBoolean("ok", result.first)
                    putString("message", result.second)
                }
                promise.resolve(map)
            } catch (error: Exception) {
                promise.reject("VERIFY_FAILED", error.message, error)
            }
        }
    }

    @ReactMethod
    fun getAnalytics(rangeHours: Double, promise: Promise) {
        worker.execute {
            try {
                val since = System.currentTimeMillis() - (rangeHours.coerceAtLeast(1.0) * 60.0 * 60.0 * 1000.0).toLong()
                val events = BlockedEventsDbHelper.get(context).readSince(since)
                val array = Arguments.createArray()
                events.forEach { event ->
                    array.pushMap(
                        Arguments.createMap().apply {
                            putString("domain", event.domain)
                            putString("category", event.category)
                            putDouble("timestamp", event.timestamp.toDouble())
                        }
                    )
                }
                promise.resolve(Arguments.createMap().apply { putArray("events", array) })
            } catch (error: Exception) {
                promise.reject("ANALYTICS_FAILED", error.message, error)
            }
        }
    }

    @ReactMethod
    fun copyToClipboard(value: String, promise: Promise) {
        try {
            val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.setPrimaryClip(ClipData.newPlainText("DNS address", value))
            promise.resolve(true)
        } catch (error: Exception) {
            promise.reject("CLIPBOARD_FAILED", error.message, error)
        }
    }

    @ReactMethod
    fun openVpnSettings(promise: Promise) {
        try {
            val intent = Intent(Settings.ACTION_VPN_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            promise.resolve(true)
        } catch (error: Exception) {
            promise.reject("VPN_SETTINGS_FAILED", error.message, error)
        }
    }

    @ReactMethod
    fun getOnboardingComplete(promise: Promise) {
        val complete = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getBoolean(KEY_ONBOARDED, false)
        promise.resolve(complete)
    }

    @ReactMethod
    fun setOnboardingComplete(promise: Promise) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_ONBOARDED, true)
            .apply()
        promise.resolve(true)
    }

    override fun invalidate() {
        super.invalidate()
        context.removeActivityEventListener(activityListener)
        worker.shutdown()
    }

    companion object {
        private const val VPN_REQUEST_CODE = 7074
        private const val PREFS = "safeguard_preferences"
        private const val KEY_ONBOARDED = "onboarding_complete"
    }
}
