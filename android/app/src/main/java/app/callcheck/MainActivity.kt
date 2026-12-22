package app.callcheck

import android.Manifest
import android.app.Activity
import android.app.role.RoleManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView

/** Plain set-up screen: three permissions and the web address. */
class MainActivity : Activity() {
    private lateinit var status: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        status = TextView(this).apply { textSize = 16f }
        val address = EditText(this).apply { setText(Prefs.webAddress(this@MainActivity)); hint = "https://your-web-app" }
        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 96, 48, 48)
            addView(status)
            addView(Button(this@MainActivity).apply {
                text = "1. Allow call screening"
                setOnClickListener {
                    val roles = getSystemService(RoleManager::class.java)
                    startActivityForResult(roles.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING), 1)
                }
            })
            addView(Button(this@MainActivity).apply {
                text = "2. Allow pop-up over calls"
                setOnClickListener {
                    startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
                }
            })
            addView(Button(this@MainActivity).apply {
                text = "3. Allow notifications"
                setOnClickListener {
                    if (Build.VERSION.SDK_INT >= 33) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 2)
                }
            })
            addView(TextView(this@MainActivity).apply { text = "Web app address" })
            addView(address)
            addView(Button(this@MainActivity).apply {
                text = "Save address"
                setOnClickListener {
                    if (Prefs.setWebAddress(this@MainActivity, address.text.toString())) {
                        address.error = null
                        address.setText(Prefs.webAddress(this@MainActivity))
                    } else {
                        // Not an http or https address, so nothing was saved: mark the box with the expected form.
                        address.error = address.hint
                    }
                    refresh()
                }
            })
            addView(Button(this@MainActivity).apply {
                text = "Test the pop-up"
                setOnClickListener { CallPopup.show(this@MainActivity, "9876543210") }
            })
        })
    }

    override fun onResume() {
        super.onResume()
        refresh()
    }

    private fun refresh() {
        val screening = getSystemService(RoleManager::class.java).isRoleHeld(RoleManager.ROLE_CALL_SCREENING)
        val overlay = Settings.canDrawOverlays(this)
        status.text = "Call screening: ${if (screening) "on" else "off"}\n" +
            "Pop-up over calls: ${if (overlay) "on" else "off"}\n" +
            "Web app: ${Prefs.webAddress(this)}"
    }
}
