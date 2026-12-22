package com.deepfakedetection.callpopup

import android.Manifest
import android.app.role.RoleManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

/**
 * Minimal setup screen to grant Call Screening role, Overlay permission,
 * and fallback Notification permission, plus configure the web app address.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var statusView: TextView
    private lateinit var urlInput: EditText

    private val roleLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) {
        refreshStatus()
    }

    private val overlayLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) {
        refreshStatus()
    }

    private val notificationLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) {
        refreshStatus()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val pad = (16 * resources.displayMetrics.density).toInt()
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
        }

        statusView = TextView(this).apply { textSize = 15f }
        layout.addView(statusView)

        layout.addView(Button(this).apply {
            text = "1. Grant Call Screening Role"
            setOnClickListener { requestCallScreeningRole() }
        })

        layout.addView(Button(this).apply {
            text = "2. Allow Display Over Other Apps"
            setOnClickListener { requestOverlayPermission() }
        })

        layout.addView(Button(this).apply {
            text = "3. Allow Fallback Notifications"
            setOnClickListener { requestNotificationPermission() }
        })

        layout.addView(TextView(this).apply {
            text = "Web app address (HTTPS):"
            setPadding(0, pad, 0, 4)
        })

        urlInput = EditText(this).apply {
            setText(CallerPopupHelper.getWebBaseUrl(this@MainActivity))
            setSingleLine(true)
        }
        layout.addView(urlInput)

        layout.addView(Button(this).apply {
            text = "Save Web Address"
            setOnClickListener {
                CallerPopupHelper.setWebBaseUrl(this@MainActivity, urlInput.text.toString())
                refreshStatus()
            }
        })

        layout.addView(Button(this).apply {
            text = "Test Pop-up (Unknown Number)"
            setOnClickListener {
                OverlayPopupManager.showIncomingCallPrompt(this@MainActivity, "+919876543210")
            }
        })

        layout.addView(Button(this).apply {
            text = "Test Pop-up (1600 Bank Range)"
            setOnClickListener {
                OverlayPopupManager.showIncomingCallPrompt(this@MainActivity, "1600123456")
            }
        })

        setContentView(ScrollView(this).apply { addView(layout) })
        refreshStatus()
    }

    override fun onResume() {
        super.onResume()
        refreshStatus()
    }

    private fun hasCallScreeningRole(): Boolean {
        val roleManager = getSystemService(RoleManager::class.java)
        return roleManager.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)
    }

    private fun hasNotificationPermission(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
        return ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.POST_NOTIFICATIONS,
        ) == PackageManager.PERMISSION_GRANTED
    }

    private fun refreshStatus() {
        val roleOk = hasCallScreeningRole()
        val overlayOk = Settings.canDrawOverlays(this)
        val notifyOk = hasNotificationPermission()
        val webUrl = CallerPopupHelper.getWebBaseUrl(this)

        statusView.text = buildString {
            appendLine("Call Screening Role: ${if (roleOk) "Granted" else "Not granted"}")
            appendLine("Display Over Other Apps: ${if (overlayOk) "Allowed" else "Not allowed (will use notification fallback)"}")
            appendLine("Notifications (fallback): ${if (notifyOk) "Allowed" else "Not granted"}")
            appendLine("Web URL: $webUrl")
        }
    }

    private fun requestCallScreeningRole() {
        val roleManager = getSystemService(RoleManager::class.java)
        if (!roleManager.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING)) return
        if (roleManager.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)) return
        roleLauncher.launch(roleManager.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING))
    }

    private fun requestOverlayPermission() {
        if (Settings.canDrawOverlays(this)) return
        val intent = Intent(
            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:$packageName"),
        )
        overlayLauncher.launch(intent)
    }

    private fun requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !hasNotificationPermission()) {
            notificationLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }
}
