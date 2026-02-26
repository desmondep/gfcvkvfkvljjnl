package com.v2ray.ang.service

import android.app.Service
import android.content.Intent
import android.os.IBinder
import com.v2ray.ang.AppConfig
import com.v2ray.ang.AppConfig.MSG_MEASURE_CONFIG
import com.v2ray.ang.AppConfig.MSG_MEASURE_CONFIG_CANCEL
import com.v2ray.ang.handler.MmkvManager
import com.v2ray.ang.handler.V2RayNativeManager
import com.v2ray.ang.util.MessageUtil
import java.util.Collections

/**
 * Extends Android [Service] to test (ping) all saved proxy configurations.
 *
 * ## Overview
 * When the user triggers a "Real Ping" test from the main screen, the flow is:
 * 1. [com.v2ray.ang.viewmodel.MainViewModel.testAllRealPing] sends a broadcast with key
 *    [AppConfig.MSG_MEASURE_CONFIG] via [com.v2ray.ang.util.MessageUtil.sendMsg2TestService].
 * 2. [onStartCommand] receives that intent, reads the list of server GUIDs from
 *    [com.v2ray.ang.handler.MmkvManager] (filtered by subscription ID if provided), and
 *    creates a new [RealPingWorkerService] batch worker.
 * 3. [RealPingWorkerService] launches a coroutine per GUID on a thread-pool dispatcher,
 *    calls [com.v2ray.ang.handler.V2rayConfigManager.getV2rayConfig4Speedtest] to build a
 *    minimal V2Ray config for that server, then delegates to
 *    [com.v2ray.ang.handler.V2RayNativeManager.measureOutboundDelay] (Go/Xray native code)
 *    to perform an actual HTTP round-trip through the proxy.
 * 4. For every completed test, [AppConfig.MSG_MEASURE_CONFIG_SUCCESS] is broadcast back to
 *    [com.v2ray.ang.viewmodel.MainViewModel] with a `Pair<guid, delayMillis>` so the list
 *    item can be updated in real time.
 * 5. When all coroutines finish, [AppConfig.MSG_MEASURE_CONFIG_FINISH] is broadcast so the
 *    ViewModel can optionally auto-remove invalid servers and/or sort by delay.
 *
 * ## Cancel
 * Sending an intent with key [AppConfig.MSG_MEASURE_CONFIG_CANCEL] cancels all running
 * batch workers immediately via [RealPingWorkerService.cancel].
 *
 * ## Multiple batches
 * Each "start" creates an independent [RealPingWorkerService] tracked in [activeWorkers].
 * Cancellation and cleanup are handled independently per batch so overlapping requests do
 * not interfere with each other.
 */
class V2RayTestService : Service() {

    // manage active batch workers so each batch is independent and cancellable
    private val activeWorkers = Collections.synchronizedList(mutableListOf<RealPingWorkerService>())

    /**
     * Initializes the V2Ray environment.
     */
    override fun onCreate() {
        super.onCreate()
        V2RayNativeManager.initCoreEnv(this)
    }

    /**
     * Binds the service.
     * @param intent The intent.
     * @return The binder.
     */
    override fun onBind(intent: Intent?): IBinder? {
        return null
    }

    /**
     * Cleans up resources when the service is destroyed.
     */
    override fun onDestroy() {
        super.onDestroy()
        // cancel any active workers
        val snapshot = ArrayList(activeWorkers)
        snapshot.forEach { it.cancel() }
        activeWorkers.clear()
    }

    /**
     * Handles the start command for the service.
     * @param intent The intent.
     * @param flags The flags.
     * @param startId The start ID.
     * @return The start mode.
     */
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.getIntExtra("key", 0)) {
            MSG_MEASURE_CONFIG -> {
                val subscriptionId = intent.getStringExtra("content").orEmpty()
                val guidsList = if (subscriptionId.isEmpty()) {
                    MmkvManager.decodeAllServerList()
                } else {
                    MmkvManager.decodeServerList(subscriptionId)
                }

                if (guidsList.isNotEmpty()) {
                    lateinit var worker: RealPingWorkerService
                    worker = RealPingWorkerService(this, guidsList) { status ->
                        // notify UI and remove the worker from active list when finished
                        MessageUtil.sendMsg2UI(this@V2RayTestService, AppConfig.MSG_MEASURE_CONFIG_FINISH, status)
                        activeWorkers.remove(worker)
                    }
                    activeWorkers.add(worker)
                    worker.start()
                }
            }

            MSG_MEASURE_CONFIG_CANCEL -> {
                // cancel all running batch workers independently
                val snapshot = ArrayList(activeWorkers)
                snapshot.forEach { it.cancel() }
                activeWorkers.clear()
            }
        }
        return super.onStartCommand(intent, flags, startId)
    }
}