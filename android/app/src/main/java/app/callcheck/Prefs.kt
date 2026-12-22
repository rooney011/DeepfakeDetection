package app.callcheck

import android.content.Context
import java.net.URI
import java.net.URISyntaxException

object Prefs {
    private const val FILE = "callcheck"
    private const val WEB = "web_address"
    private const val NO_WEB_ADDRESS = "https://example.invalid"

    /** Same as CALLER in engine/src/thresholds.ts: a 1600 number is "1600" and 6 more digits. */
    private const val BANK_PREFIX = "1600"
    private const val BANK_DIGITS = 10

    private val SCHEME = Regex("^[A-Za-z][A-Za-z0-9+.-]*://")

    /** The saved web app address, always http or https. A placeholder until one is saved. */
    fun webAddress(context: Context): String {
        val saved = context.getSharedPreferences(FILE, Context.MODE_PRIVATE).getString(WEB, null)
        return saved?.let { cleanWebAddress(it) } ?: NO_WEB_ADDRESS
    }

    /** Saves the address and returns true, or saves nothing and returns false if it is not a web address. */
    fun setWebAddress(context: Context, address: String): Boolean {
        val clean = cleanWebAddress(address) ?: return false
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit().putString(WEB, clean).apply()
        return true
    }

    /**
     * Pure, no Android types, so PrefsTest covers it.
     * Trims, drops a trailing "/", adds "https://" when no scheme is given.
     * Returns null unless the scheme is http or https and there is a host with a dot, such as myapp.vercel.app.
     * The dot refuses "https://" typed alone (read as the host "https") and "localhost", which a phone cannot use.
     */
    fun cleanWebAddress(text: String): String? {
        val trimmed = text.trim().trimEnd('/')
        if (trimmed.isEmpty()) return null
        val withScheme = if (SCHEME.containsMatchIn(trimmed)) trimmed else "https://$trimmed"
        val uri = try {
            URI(withScheme)
        } catch (e: URISyntaxException) {
            return null
        }
        val scheme = uri.scheme ?: return null
        val lower = scheme.lowercase()
        if (lower != "http" && lower != "https") return null
        val host = uri.host
        if (host.isNullOrEmpty() || '.' !in host) return null
        // Android matches schemes case by case, so always save them in lower case.
        return lower + withScheme.substring(scheme.length)
    }

    /**
     * Digits only, without the country code or trunk prefix, the same steps as normaliseNumber in
     * engine/src/caller.ts: keep the digits 0 to 9 only; drop a leading "00"; if 12 digits start with "91",
     * drop the "91"; if 11 digits start with "0", drop the "0". A number from another country keeps its code.
     */
    fun digits(number: String): String {
        var d = number.filter { it in '0'..'9' }
        if (d.startsWith("00")) d = d.drop(2)
        return when {
            d.length == 12 && d.startsWith("91") -> d.drop(2)
            d.length == 11 && d.startsWith("0") -> d.drop(1)
            else -> d
        }
    }

    /** True only for "1600" and exactly 6 more digits once the Indian prefix is removed, as isBankNumber in the engine. */
    fun isBankRange(number: String): Boolean {
        val d = digits(number)
        return d.length == BANK_DIGITS && d.startsWith(BANK_PREFIX)
    }
}
