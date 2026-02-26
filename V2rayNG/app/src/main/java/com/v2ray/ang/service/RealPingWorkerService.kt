package com.v2ray.ang.service

import android.content.Context
import com.v2ray.ang.AppConfig
import com.v2ray.ang.handler.SettingsManager
import com.v2ray.ang.handler.V2RayNativeManager
import com.v2ray.ang.handler.V2rayConfigManager
import com.v2ray.ang.util.MessageUtil
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineName
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.joinAll
import kotlinx.coroutines.launch
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/**
 * Runs a batch of real-ping tests concurrently and independently.
 *
 * ## Responsibilities
 * - Accepts a list of server GUIDs and tests each one in parallel using a
 *   fixed-thread-pool dispatcher sized to `availableProcessors * 4`.
 * - For each GUID, calls [startRealPing] which:
 *   1. Generates a minimal V2Ray/Xray configuration via
 *      [com.v2ray.ang.handler.V2rayConfigManager.getV2rayConfig4Speedtest].
 *   2. Passes that configuration to
 *      [com.v2ray.ang.handler.V2RayNativeManager.measureOutboundDelay] (Go native),
 *      which starts a temporary proxy, sends an HTTP request to the configured delay-test
 *      URL, and returns the round-trip latency in milliseconds (or `-1` on failure).
 * - After every individual result, broadcasts [AppConfig.MSG_MEASURE_CONFIG_SUCCESS] with
 *   `Pair<guid, delayMillis>` and [AppConfig.MSG_MEASURE_CONFIG_NOTIFY] with the running
 *   count so the UI can update incrementally.
 * - Invokes [onFinish] with `"0"` when all tests complete normally, or `"-1"` if the batch
 *   was cancelled via [cancel].
 *
 * ## Lifecycle
 * - Call [start] once to begin the batch.
 * - Call [cancel] at any time to abort all in-flight tests; the dispatcher is shut down
 *   automatically when the batch ends (normally or via cancellation).
 *
 * ## Thread safety
 * Each batch owns its own [SupervisorJob] + [CoroutineScope], so cancelling one batch does
 * not affect other batches or the main VPN service.
 */
class RealPingWorkerService(
    private val context: Context,
    private val guids: List<String>,
    private val onFinish: (status: String) -> Unit = {}
) {
    private val job = SupervisorJob()
    private val cpu = Runtime.getRuntime().availableProcessors().coerceAtLeast(1)
    private val dispatcher = Executors.newFixedThreadPool(cpu * 4).asCoroutineDispatcher()
    private val scope = CoroutineScope(job + dispatcher + CoroutineName("RealPingBatchWorker"))

    private val runningCount = AtomicInteger(0)
    private val totalCount = AtomicInteger(0)

    fun start() {
        val jobs = guids.map { guid ->
            totalCount.incrementAndGet()
            scope.launch {
                runningCount.incrementAndGet()
                try {
                    val result = startRealPing(guid)
                    MessageUtil.sendMsg2UI(context, AppConfig.MSG_MEASURE_CONFIG_SUCCESS, Pair(guid, result))
                } finally {
                    val count = totalCount.decrementAndGet()
                    val left = runningCount.decrementAndGet()
                    MessageUtil.sendMsg2UI(context, AppConfig.MSG_MEASURE_CONFIG_NOTIFY, "$left / $count")
                }
            }
        }

        scope.launch {
            try {
                joinAll(*jobs.toTypedArray())
                onFinish("0")
            } catch (_: CancellationException) {
                onFinish("-1")
            } finally {
                close()
            }
        }
    }

    fun cancel() {
        job.cancel()
    }

    private fun close() {
        try {
            dispatcher.close()
        } catch (_: Throwable) {
            // ignore
        }
    }

    /**
     * Performs a real-ping test for a single server configuration.
     *
     * @param guid The unique identifier of the server profile stored in MMKV.
     * @return The round-trip latency in milliseconds measured by the Xray core, or `-1` if
     *         the configuration could not be built or the connection failed.
     */
    private fun startRealPing(guid: String): Long {
        val retFailure = -1L
        val configResult = V2rayConfigManager.getV2rayConfig4Speedtest(context, guid)
        if (!configResult.status) {
            return retFailure
        }
        return V2RayNativeManager.measureOutboundDelay(configResult.content, SettingsManager.getDelayTestUrl())
    }
}

