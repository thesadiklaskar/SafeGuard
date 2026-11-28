# The native module is discovered and its @ReactMethod methods are invoked
# through React Native's bridge, so preserve those reflective entry points.
-keep class com.safeguarddns.VpnModule { *; }
-keep class com.safeguarddns.VpnModulePackage { *; }
-keepclassmembers class * {
    @com.facebook.react.bridge.ReactMethod <methods>;
}

# Preserve JNI entry points used by native Android / React Native libraries.
-keepclasseswithmembernames class * {
    native <methods>;
}
