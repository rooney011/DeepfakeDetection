package com.deepfakedetection.callpopup

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CallerPopupHelperTest {

    @Test
    fun detects1600NumbersCorrectly() {
        assertTrue(CallerPopupHelper.is1600Number("1600123456"))
        assertTrue(CallerPopupHelper.is1600Number("1600-123-456"))
        assertTrue(CallerPopupHelper.is1600Number("+91 1600 123 456"))

        assertFalse(CallerPopupHelper.is1600Number("+91 9876543210"))
        assertFalse(CallerPopupHelper.is1600Number(null))
        assertFalse(CallerPopupHelper.is1600Number(""))
    }

    @Test
    fun popupCopyNeverUsesWordSpamAndIncludes1600Note() {
        val standard = CallerPopupHelper.buildPopupMessage("+919876543210")
        assertEquals("Unknown number. Says they are your bank?", standard)
        assertFalse(standard.lowercase().contains("spam"))

        val bank1600 = CallerPopupHelper.buildPopupMessage("1600123456")
        assertTrue(bank1600.contains("Unknown number. Says they are your bank?"))
        assertTrue(
            bank1600.contains(
                "This number range is kept for banks and government. Still never share an OTP.",
            ),
        )
        assertFalse(bank1600.lowercase().contains("spam"))
    }

    @Test
    fun buildsCallerCheckUrlWithFragmentOnly() {
        val withNum = CallerPopupHelper.buildCallerCheckUrl(
            "https://example.vercel.app/",
            "+91 9876543210",
        )
        assertTrue(withNum.startsWith("https://example.vercel.app/caller#n="))
        assertFalse(withNum.contains("?"))

        val withoutNum = CallerPopupHelper.buildCallerCheckUrl(
            "https://example.vercel.app",
            null,
        )
        assertEquals("https://example.vercel.app/caller", withoutNum)
    }
}
