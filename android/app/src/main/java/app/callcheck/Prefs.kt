package app.callcheck

import android.content.Context

object Prefs {
    private const val FILE = "callcheck"
    private const val WEB = "web_address"

    fun webAddress(context: Context): String =
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).getString(WEB, null) ?: "https://example.invalid"

    fun setWebAddress(context: Context, address: String) {
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit().putString(WEB, address.trim().trimEnd('/')).apply()
    }

    /** Digits only, without +91 or a leading 0, as in the engine's caller rules. */
    fun digits(number: String): String {
        val d = number.filter { it.isDigit() }
        return when {
            d.length == 12 && d.startsWith("91") -> d.drop(2)
            d.length == 11 && d.startsWith("0") -> d.drop(1)
            else -> d
        }
    }
}
