package app.callcheck

import android.app.KeyguardManager
import android.provider.Settings
import android.telecom.Call
import android.telecom.CallScreeningService

/**
 * Android calls this for incoming calls from numbers outside the contacts.
 * It always lets the call through at once, never blocks or silences it, then shows the pop-up.
 * It never logs or stores the number.
 */
class CallScreener : CallScreeningService() {
    override fun onScreenCall(details: Call.Details) {
        respondToCall(details, CallResponse.Builder().build())
        if (details.callDirection != Call.Details.DIRECTION_INCOMING) return
        val number = details.handle?.schemeSpecificPart.orEmpty()
        val locked = getSystemService(KeyguardManager::class.java).isKeyguardLocked
        if (Settings.canDrawOverlays(this) && !locked) {
            CallPopup.show(this, number)
        } else {
            CallPopup.notify(this, number)
        }
    }
}
