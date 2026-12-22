package app.callcheck

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/** Plain pop-up until the design arrives. Never says "Spam": we cannot know that while it rings. */
object CallPopup {
    private const val CHANNEL = "calls"
    private var shown: View? = null

    fun message(number: String): String =
        if (Prefs.isBankRange(number))
            "This number range is kept for banks and government. Still never share an OTP."
        else
            "Unknown number. Says they are your bank?"

    /**
     * Opens our caller check. The number goes after #, so the browser never sends it to any server. It can still
     * land in the browser's history, so the caller page reads it once and removes it from the address bar at once
     * (history.replaceState), and never stores it (CLAUDE.md rule 6).
     */
    fun checkIntent(context: Context, number: String): Intent =
        Intent(Intent.ACTION_VIEW, Uri.parse("${Prefs.webAddress(context)}/caller#n=${Uri.encode(number)}"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    /** Falls back to the notification when the pop-up is not allowed or cannot be shown, so it never crashes. */
    fun show(context: Context, number: String) {
        Handler(Looper.getMainLooper()).post {
            if (!Settings.canDrawOverlays(context)) {
                notify(context, number)
                return@post
            }
            val windows = context.getSystemService(WindowManager::class.java)
            shown?.let { runCatching { windows.removeView(it) } }
            val close = { shown?.let { runCatching { windows.removeView(it) } }; shown = null }
            val box = LinearLayout(context).apply {
                orientation = LinearLayout.VERTICAL
                setBackgroundColor(Color.WHITE)
                setPadding(40, 40, 40, 40)
                addView(TextView(context).apply { text = message(number); textSize = 18f; setTextColor(Color.BLACK) })
                addView(LinearLayout(context).apply {
                    addView(Button(context).apply {
                        text = "Check caller"
                        setOnClickListener { runCatching { context.startActivity(checkIntent(context, number)) }; close() }
                    })
                    addView(Button(context).apply { text = "Close"; setOnClickListener { close() } })
                })
            }
            val params = WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                PixelFormat.TRANSLUCENT,
            ).apply { gravity = Gravity.TOP; y = 120 }
            try {
                windows.addView(box, params)
            } catch (e: RuntimeException) {
                // For example BadTokenException when the permission was removed after the check above.
                notify(context, number)
                return@post
            }
            shown = box
            Handler(Looper.getMainLooper()).postDelayed({ if (shown === box) close() }, 60_000)
        }
    }

    /** When the pop-up is not allowed or the phone is locked: a high-priority notification instead. */
    fun notify(context: Context, number: String) {
        val manager = context.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel(CHANNEL, "Incoming calls", NotificationManager.IMPORTANCE_HIGH))
        val open = PendingIntent.getActivity(context, 0, checkIntent(context, number), PendingIntent.FLAG_IMMUTABLE)
        val notification = Notification.Builder(context, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("Unknown number calling")
            .setContentText(message(number))
            .setCategory(Notification.CATEGORY_CALL)
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        manager.notify(1, notification)
    }
}
