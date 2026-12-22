package app.kirja.timers

import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

private const val CHANNEL = "running-timers"
private const val TAG = "kirja-timer:"

class ActionRecord : Record {
  @Field val label: String = ""
  @Field val url: String = ""
}

class TimerRecord : Record {
  @Field val id: String = ""
  @Field val title: String = ""
  @Field val endsAt: Double = 0.0
  @Field val url: String = ""
  @Field val actions: List<ActionRecord> = emptyList()
}

/** One silent notification per running timer. The system counts down, so nothing has to run. */
class TimerNotificationsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("KirjaTimerNotifications")

    AsyncFunction("show") { channelName: String, timers: List<TimerRecord> ->
      val manager = NotificationManagerCompat.from(context)
      manager.createNotificationChannel(
        NotificationChannelCompat.Builder(CHANNEL, NotificationManagerCompat.IMPORTANCE_LOW)
          .setName(channelName)
          .setShowBadge(false)
          .build()
      )
      val now = System.currentTimeMillis()
      val running = timers.filter { it.endsAt > now }
      val wanted = running.map { TAG + it.id }.toSet()
      val system = context.getSystemService(NotificationManager::class.java)
      for (shown in system.activeNotifications) {
        val tag = shown.tag ?: continue
        if (tag.startsWith(TAG) && tag !in wanted) manager.cancel(tag, 0)
      }
      if (!manager.areNotificationsEnabled()) return@AsyncFunction
      for (timer in running) show(manager, timer, now)
    }
  }

  @android.annotation.SuppressLint("MissingPermission")
  private fun show(manager: NotificationManagerCompat, timer: TimerRecord, now: Long) {
    val end = timer.endsAt.toLong()
    val builder = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(R.drawable.kirja_timer)
      .setContentTitle(timer.title)
      .setContentIntent(open(timer.url))
      .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setSilent(true)
      .setOnlyAlertOnce(true)
      .setShowWhen(true)
      .setWhen(end)
      .setUsesChronometer(true)
      .setChronometerCountDown(true)
      // The alarm takes over at the end.
      .setTimeoutAfter(end - now)
    for (action in timer.actions) builder.addAction(0, action.label, open(action.url))
    manager.notify(TAG + timer.id, 0, builder.build())
  }

  private fun open(url: String): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return PendingIntent.getActivity(
      context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }
}
