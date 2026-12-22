package com.deepfakedetection.callpopup

import android.content.Context
import java.net.URLEncoder
import java.nio.charset.StandardCharsets

/**
 * Pure helper functions for Lane C call pop-up copy, 1600-series detection,
 * and fragment-only deep link construction.
 * Never log phone numbers anywhere in this file.
 */
object CallerPopupHelper {
    private const val PREFS_NAME = "caller_popup_prefs"
    private const val KEY_WEB_BASE_URL = "web_base_url"

    const val UNKNOWN_PROMPT = "Unknown number. Says they are your bank?"
    const val NOTE_1600 = "This number range is kept for banks and government. Still never share an OTP."
    const val ACTION_CHECK_CALLER = "Check caller"
    const val ACTION_CLOSE = "Close"

    fun normalizeDigits(rawNumber: String?): String {
        if (rawNumber.isNullOrBlank()) return ""
        val sb = StringBuilder(rawNumber.length)
        for (ch in rawNumber) {
            if (ch in '0'..'9') sb.append(ch)
        }
        return sb.toString()
    }

    /**
     * Checks whether the incoming number is in India's 1600 service-call range
     * (either local 1600... or +91 1600...).
     */
    fun is1600Number(rawNumber: String?): Boolean {
        val digits = normalizeDigits(rawNumber)
        if (digits.startsWith("1600")) return true
        if (digits.startsWith("911600") && digits.length >= 12) return true
        return false
    }

    fun buildPopupMessage(rawNumber: String?): String {
        return if (is1600Number(rawNumber)) {
            "$UNKNOWN_PROMPT\n$NOTE_1600"
        } else {
            UNKNOWN_PROMPT
        }
    }

    /**
     * Builds `<web address>/caller#n=<number>`.
     * Putting the number after `#` keeps it strictly in the browser on the phone
     * and prevents it from being sent to the web server in HTTP requests.
     */
    fun buildCallerCheckUrl(webBaseUrl: String, rawNumber: String?): String {
        val trimmedBase = webBaseUrl.trim().trimEnd('/')
        val base = if (trimmedBase.isEmpty()) BuildConfig.DEFAULT_WEB_BASE_URL.trimEnd('/') else trimmedBase
        val cleaned = rawNumber?.trim().orEmpty()
        return if (cleaned.isEmpty()) {
            "$base/caller"
        } else {
            val encoded = URLEncoder.encode(cleaned, StandardCharsets.UTF_8.toString())
            "$base/caller#n=$encoded"
        }
    }

    fun getWebBaseUrl(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val saved = prefs.getString(KEY_WEB_BASE_URL, null)?.trim()
        return if (saved.isNullOrEmpty()) BuildConfig.DEFAULT_WEB_BASE_URL else saved
    }

    fun setWebBaseUrl(context: Context, url: String) {
        val trimmed = url.trim().trimEnd('/')
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_WEB_BASE_URL, trimmed)
            .apply()
    }
}
