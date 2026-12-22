package com.deepfakedetection.callpopup

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/**
 * Displays a non-blocking overlay window (TYPE_APPLICATION_OVERLAY) on top of the call screen,
 * or falls back to a high-priority notification when overlay permission is not allowed.
 * Uses applicationContext so the pop-up stays visible even after CallScreeningService unbinds.
 */
object OverlayPopupManager {
    private const val CHANNEL_ID = "unknown_caller_check"
    private const val NOTIFICATION_ID = 16001
    private val mainHandler = Handler(Looper.getMainLooper())
    private var currentOverlay: View? = null

    fun showIncomingCallPrompt(context: Context, rawNumber: String?) {
        val appCtx = context.applicationContext
        mainHandler.post {
            if (Settings.canDrawOverlays(appCtx)) {
                val shown = showOverlay(appCtx, rawNumber)
                if (!shown) {
                    showFallbackNotification(appCtx, rawNumber)
                }
            } else {
                showFallbackNotification(appCtx, rawNumber)
            }
        }
    }

    fun dismissOverlay(context: Context) {
        val appCtx = context.applicationContext
        mainHandler.post {
            removeExistingOverlay(appCtx)
        }
    }

    private fun removeExistingOverlay(appCtx: Context) {
        val view = currentOverlay ?: return
        currentOverlay = null
        val wm = appCtx.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        runCatching { wm.removeViewImmediate(view) }
    }

    private fun showOverlay(appCtx: Context, rawNumber: String?): Boolean {
        removeExistingOverlay(appCtx)

        val wm = appCtx.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val container = buildOverlayView(appCtx, rawNumber)

        @Suppress("DEPRECATION")
        val flags =
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            flags,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            y = dp(appCtx, 40)
        }

        return try {
            wm.addView(container, params)
            currentOverlay = container
            true
        } catch (_: Exception) {
            currentOverlay = null
            false
        }
    }

    private fun buildOverlayView(appCtx: Context, rawNumber: String?): View {
        val pad = dp(appCtx, 16)
        val outer = LinearLayout(appCtx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, dp(appCtx, 12), pad, dp(appCtx, 12))
        }

        val card = LinearLayout(appCtx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
            elevation = dp(appCtx, 8).toFloat()
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#111111"))
                cornerRadius = dp(appCtx, 12).toFloat()
                setStroke(dp(appCtx, 1), Color.parseColor("#444444"))
            }
        }

        val messageView = TextView(appCtx).apply {
            text = CallerPopupHelper.buildPopupMessage(rawNumber)
            setTextColor(Color.WHITE)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
        }
        card.addView(messageView)

        val buttonRow = LinearLayout(appCtx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.END
            setPadding(0, dp(appCtx, 12), 0, 0)
        }

        val closeBtn = Button(appCtx).apply {
            text = CallerPopupHelper.ACTION_CLOSE
            setOnClickListener {
                dismissOverlay(appCtx)
            }
        }

        val checkBtn = Button(appCtx).apply {
            text = CallerPopupHelper.ACTION_CHECK_CALLER
            setOnClickListener {
                dismissOverlay(appCtx)
                openCallerWebPage(appCtx, rawNumber)
            }
        }

        buttonRow.addView(closeBtn)
        buttonRow.addView(checkBtn)
        card.addView(buttonRow)
        outer.addView(card)
        return outer
    }

    private fun openCallerWebPage(appCtx: Context, rawNumber: String?) {
        val url = CallerPopupHelper.buildCallerCheckUrl(
            CallerPopupHelper.getWebBaseUrl(appCtx),
            rawNumber,
        )
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching { appCtx.startActivity(intent) }
    }

    private fun showFallbackNotification(appCtx: Context, rawNumber: String?) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                appCtx,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }

        val manager = appCtx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            appCtx.getString(R.string.notification_channel_name),
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = CallerPopupHelper.UNKNOWN_PROMPT
        }
        manager.createNotificationChannel(channel)

        val checkUrl = CallerPopupHelper.buildCallerCheckUrl(
            CallerPopupHelper.getWebBaseUrl(appCtx),
            rawNumber,
        )
        val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse(checkUrl)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val pendingOpen = PendingIntent.getActivity(
            appCtx,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val message = CallerPopupHelper.buildPopupMessage(rawNumber)
        val notification = NotificationCompat.Builder(appCtx, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.sym_call_incoming)
            .setContentTitle(appCtx.getString(R.string.notification_title))
            .setContentText(message)
            .setStyle(NotificationCompat.BigTextStyle().bigText(message))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(pendingOpen)
            .addAction(0, CallerPopupHelper.ACTION_CHECK_CALLER, pendingOpen)
            .build()

        NotificationManagerCompat.from(appCtx).notify(NOTIFICATION_ID, notification)
    }

    private fun dp(context: Context, value: Int): Int {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value.toFloat(),
            context.resources.displayMetrics,
        ).toInt()
    }
}
