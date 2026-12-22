package app.callcheck

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Same cases as isBankNumber and normaliseNumber in engine/src/caller.test.ts (CLAUDE.md section 5, 1600 rule). */
class PrefsTest {
    @Test
    fun bankRangeFor1600AndSixMoreDigitsWithAnyIndianPrefix() {
        for (n in listOf(
            "1600123456", "1600 123 456", "+91 1600 123 456", "0091 1600 123 456",
            "01600123456", "+91-1600-123-456", "911600123456",
        )) {
            assertTrue(n, Prefs.isBankRange(n))
        }
    }

    @Test
    fun notBankRangeForAnotherCountryOrTheWrongLength() {
        for (n in listOf(
            "+16005550100", "+1 600 555 0100", "1600", "160012345", "16001234567",
            "160012345678901", "9876543210", "", "0016005550100",
        )) {
            assertFalse(n, Prefs.isBankRange(n))
        }
    }

    @Test
    fun digitsDropOnlyTheIndianPrefix() {
        assertEquals("9876543210", Prefs.digits("+91 98765-43210"))
        assertEquals("9876543210", Prefs.digits("09876543210"))
        assertEquals("9876543210", Prefs.digits("0091 98765 43210"))
        assertEquals("1600123456", Prefs.digits("1600 123 456"))
        assertEquals("1600123456", Prefs.digits("0091 1600 123 456"))
        assertEquals("16005550100", Prefs.digits("+1 600 555 0100"))
        assertEquals("16005550100", Prefs.digits("0016005550100"))
    }

    @Test
    fun digitsKeepOnlyZeroToNineAsTheEngineDoes() {
        // Devanagari digits 1, 6, 0, 0 are not 0 to 9, so they are dropped, as /\D/g drops them in the engine.
        assertEquals("123456", Prefs.digits("\u0967\u096C\u0966\u0966123456"))
        assertFalse(Prefs.isBankRange("\u0967\u096C\u0966\u0966123456"))
    }

    @Test
    fun popUpWordsFollowTheBankRange() {
        val bank = "This number range is kept for banks and government. Still never share an OTP."
        val unknown = "Unknown number. Says they are your bank?"
        assertEquals(bank, CallPopup.message("+91 1600 123 456"))
        assertEquals(unknown, CallPopup.message("+1 600 555 0100"))
        assertEquals(unknown, CallPopup.message("1600"))
        assertEquals(unknown, CallPopup.message("9876543210"))
    }

    @Test
    fun webAddressGetsHttpsAndLosesTheTrailingSlash() {
        assertEquals("https://myapp.vercel.app", Prefs.cleanWebAddress("myapp.vercel.app"))
        assertEquals("https://x.app", Prefs.cleanWebAddress("https://x.app/"))
        assertEquals("https://x.app", Prefs.cleanWebAddress("  https://x.app//  "))
        assertEquals("https://X.app", Prefs.cleanWebAddress("HTTPS://X.app"))
        assertEquals("http://192.168.1.5:3000", Prefs.cleanWebAddress("http://192.168.1.5:3000/"))
        assertEquals("https://a-b.trycloudflare.com", Prefs.cleanWebAddress("a-b.trycloudflare.com"))
        assertEquals("https://x.app/app", Prefs.cleanWebAddress("https://x.app/app/"))
    }

    @Test
    fun webAddressRefusedUnlessHttpOrHttpsWithAHost() {
        for (text in listOf(
            "ftp://x", "", "   ", "/", "https://", "https:", "javascript:alert(1)", "mailto:x",
            "my app.com", "file:///sdcard/x", "localhost:3000",
        )) {
            assertNull(text, Prefs.cleanWebAddress(text))
        }
    }
}
