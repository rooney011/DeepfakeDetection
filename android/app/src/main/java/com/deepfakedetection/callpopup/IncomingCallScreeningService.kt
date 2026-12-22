package com.deepfakedetection.callpopup

import android.telecom.Call
import android.telecom.CallScreeningService

/**
 * Screens unknown incoming calls without blocking or silencing them.
 * Android invokes this only for numbers outside the user's contacts.
 */
class IncomingCallScreeningService : CallScreeningService() {

    override fun onScreenCall(callDetails: Call.Details) {
        // Always allow the call immediately; never block or silence it.
        val response = CallResponse.Builder()
            .setDisallowCall(false)
            .setRejectCall(false)
            .setSilenceCall(false)
            .setSkipCallLog(false)
            .setSkipNotification(false)
            .build()
        respondToCall(callDetails, response)

        if (callDetails.callDirection != Call.Details.DIRECTION_INCOMING) {
            return
        }

        // Do not log rawNumber anywhere.
        val rawNumber = callDetails.handle?.schemeSpecificPart
        OverlayPopupManager.showIncomingCallPrompt(this, rawNumber)
    }
}
