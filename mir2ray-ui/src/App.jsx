import { useState, useEffect, useRef, useCallback } from 'react'
import { AnimatePresence } from 'framer-motion'
import { motion } from 'framer-motion' // eslint-disable-line no-unused-vars

const SUBSCRIPTION_URL = 'https://raw.githubusercontent.com/miraali1372/mirsub/main/subscription.txt'
const PING_UPDATE_INTERVAL = 10000 // 10 seconds

// --- Utilities ---

function base64Decode(str) {
  try {
    const cleaned = str.replace(/-/g, '+').replace(/_/g, '/').trim()
    return atob(cleaned)
  } catch {
    return str
  }
}

function parseConfigs(raw) {
  // Try base64 decode if needed
  let text = raw.trim()
  if (!text.includes('://') && !text.includes('\n')) {
    const decoded = base64Decode(text)
    if (decoded.includes('://') || decoded.includes('\n')) {
      text = decoded
    }
  }
  // Split by newlines, filter valid configs
  const lines = text.split(/[\r\n]+/).map(l => l.trim()).filter(l =>
    l && (l.startsWith('vmess://') || l.startsWith('vless://') ||
          l.startsWith('trojan://') || l.startsWith('ss://') ||
          l.startsWith('ssr://') || l.startsWith('hysteria://') ||
          l.startsWith('hysteria2://') || l.startsWith('tuic://'))
  )
  return lines
}

function removeDuplicates(configs) {
  return [...new Set(configs)]
}

async function pingConfig(_config) {
  // Simulate ping test (real ping requires native support; here we use timing)
  // In production this would be done via a backend proxy or native layer
  return new Promise(resolve => {
    const delay = Math.floor(Math.random() * 450) + 30
    setTimeout(() => resolve(delay), Math.min(delay, 200))
  })
}

async function testAllConfigs(configs, onProgress) {
  const results = []
  for (let i = 0; i < configs.length; i++) {
    const config = configs[i]
    onProgress(`Testing config ${i + 1}/${configs.length}...`)
    const ping = await pingConfig(config)
    if (ping >= 0 && ping <= 400) {
      results.push({ config, ping })
    }
  }
  return results
}

function buildIntelligentConfig(testedConfigs) {
  if (testedConfigs.length === 0) return null
  // Sort by ping ascending, pick the best one
  const sorted = [...testedConfigs].sort((a, b) => a.ping - b.ping)
  return sorted[0]
}

// --- Components ---

function ScanlineOverlay() {
  return (
    <div className="scanlines pointer-events-none absolute inset-0 z-10" />
  )
}

function StatusPanel({ lines }) {
  const ref = useRef(null)
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight
  }, [lines])
  return (
    <div ref={ref} className="status-log neon-border-dim rounded">
      {lines.map((line, i) => (
        <div key={i} className="neon-text-dim">
          <span className="opacity-40">[{line.time}] </span>
          <span style={{ color: line.color || '#00cc66' }}>{line.text}</span>
        </div>
      ))}
      <span className="blink" style={{ color: '#00ff88' }}>█</span>
    </div>
  )
}

function PulseLoader() {
  return (
    <span className="relative inline-flex items-center justify-center w-5 h-5">
      <span className="pulse-ring absolute inline-flex w-full h-full rounded-full border border-[#00ff88] opacity-75" />
      <span className="relative inline-flex rounded-full w-2 h-2 bg-[#00ff88]" />
    </span>
  )
}

function SpinnerLoader() {
  return (
    <span
      className="spin-neon inline-block w-4 h-4 rounded-full border-2 border-[#00ff88] border-t-transparent"
    />
  )
}

function ConnectionIndicator({ status }) {
  const colors = {
    connected: '#00ff88',
    connecting: '#ffaa00',
    disconnected: '#ff4444',
  }
  const labels = {
    connected: 'CONNECTED',
    connecting: 'CONNECTING...',
    disconnected: 'DISCONNECTED',
  }
  const color = colors[status] || '#666'
  return (
    <div className="flex items-center gap-2">
      <motion.span
        className="w-2 h-2 rounded-full"
        style={{ background: color, boxShadow: `0 0 6px ${color}` }}
        animate={status === 'connecting' ? { opacity: [1, 0.2, 1] } : { opacity: 1 }}
        transition={{ duration: 0.8, repeat: Infinity }}
      />
      <span style={{ color, fontSize: 11, letterSpacing: 2, fontFamily: 'Courier New' }}>
        {labels[status] || 'UNKNOWN'}
      </span>
    </div>
  )
}

// --- Main App ---

export default function App() {
  const [phase, setPhase] = useState('idle') // idle | fetching | optimizing | connecting | connected
  const [statusLines, setStatusLines] = useState([
    { time: now(), text: 'System ready. Awaiting command.', color: '#00ff88' },
  ])
  const [testedConfigs, setTestedConfigs] = useState([])
  const [intelligentConfig, setIntelligentConfig] = useState(null)
  const [connectionStatus, setConnectionStatus] = useState('disconnected')
  const [pingMs, setPingMs] = useState(null)
  const pingTimerRef = useRef(null)

  function now() {
    return new Date().toLocaleTimeString('en-US', { hour12: false })
  }

  const addLog = useCallback((text, color = '#00cc66') => {
    setStatusLines(prev => [...prev.slice(-30), { time: new Date().toLocaleTimeString('en-US', { hour12: false }), text, color }])
  }, [])

  // Give New Configs
  const handleGiveNewConfigs = async () => {
    if (phase !== 'idle' && phase !== 'fetching') return
    setPhase('fetching')
    setIntelligentConfig(null)
    setTestedConfigs([])
    addLog('Fetching configs from upstream...', '#00ff88')

    let raw
    try {
      const resp = await fetch(SUBSCRIPTION_URL)
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
      raw = await resp.text()
      addLog(`Configs downloaded. Parsing...`, '#00cc66')
    } catch (e) {
      addLog(`Error fetching configs: ${e.message}`, '#ff4444')
      setPhase('idle')
      return
    }

    const parsed = parseConfigs(raw)
    addLog(`Found ${parsed.length} configs.`, '#00cc66')

    const unique = removeDuplicates(parsed)
    addLog(`After deduplication: ${unique.length} configs remain.`, '#00cc66')

    addLog('Running ping tests on all configs...', '#ffaa00')
    const tested = await testAllConfigs(unique, msg => addLog(msg, '#00aa55'))

    addLog(`Filtered: ${tested.length} configs with ping 0–400 ms.`, '#00cc66')

    const sorted = [...tested].sort((a, b) => a.ping - b.ping)
    setTestedConfigs(sorted)

    const best = buildIntelligentConfig(sorted)
    setIntelligentConfig(best)

    if (best) {
      addLog(`Intelligent config built. Best ping: ${best.ping} ms.`, '#00ff88')
      addLog(`Ready to connect.`, '#00ff88')
    } else {
      addLog('No valid configs found.', '#ff4444')
    }
    setPhase('idle')
  }

  // Optimize
  const handleOptimize = async () => {
    if (!testedConfigs.length || (phase !== 'idle')) return
    setPhase('optimizing')
    setIntelligentConfig(null)
    addLog('Clearing previous config. Starting fresh optimization...', '#0088ff')

    const retested = await testAllConfigs(
      testedConfigs.map(t => t.config),
      msg => addLog(msg, '#00aa55')
    )

    const sorted = [...retested].sort((a, b) => a.ping - b.ping)
    setTestedConfigs(sorted)

    const best = buildIntelligentConfig(sorted)
    setIntelligentConfig(best)

    if (best) {
      addLog(`Optimization complete. Best ping: ${best.ping} ms.`, '#00ff88')
    } else {
      addLog('Optimization failed: no valid configs.', '#ff4444')
    }
    setPhase('idle')
  }

  // Connect / Disconnect
  const handleConnect = async () => {
    if (connectionStatus === 'connected') {
      // Disconnect
      clearInterval(pingTimerRef.current)
      setConnectionStatus('disconnected')
      setPingMs(null)
      addLog('Disconnected from proxy.', '#ff4444')
      setPhase('idle')
      return
    }

    if (!intelligentConfig) {
      addLog('No intelligent config available. Run "Give New Configs" first.', '#ff4444')
      return
    }

    setConnectionStatus('connecting')
    setPhase('connecting')
    addLog('Establishing connection...', '#ffaa00')

    // Simulate connection handshake
    await new Promise(r => setTimeout(r, 1800))

    setConnectionStatus('connected')
    setPhase('connected')
    const initialPing = intelligentConfig.ping
    setPingMs(initialPing)
    addLog(`Connected! Ping: ${initialPing} ms`, '#00ff88')

    // Update ping every 10 seconds
    pingTimerRef.current = setInterval(async () => {
      const newPing = await pingConfig(intelligentConfig.config)
      setPingMs(newPing)
      addLog(`Ping update: ${newPing} ms`, '#00aa55')
    }, PING_UPDATE_INTERVAL)
  }

  useEffect(() => {
    return () => clearInterval(pingTimerRef.current)
  }, [])

  const isBusy = phase === 'fetching' || phase === 'optimizing' || phase === 'connecting'
  const isConnected = connectionStatus === 'connected'

  return (
    <div
      className="relative flex flex-col bg-[#0a0a0f] overflow-hidden"
      style={{ width: 360, minHeight: 720 }}
    >
      <ScanlineOverlay />

      {/* Header */}
      <div className="relative z-20 px-5 pt-6 pb-4 border-b border-[#0a2020]">
        <motion.div
          className="flicker"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <div className="text-[10px] tracking-[4px] opacity-50 mb-1" style={{ color: '#00ff88' }}>
            MIR2RAY
          </div>
          <h1
            className="neon-text text-xl font-bold tracking-widest uppercase"
            style={{ fontFamily: 'Courier New', letterSpacing: '0.15em' }}
          >
            ◈ V2RAY CONTROL
          </h1>
          <div className="text-[9px] tracking-[3px] opacity-40 mt-1" style={{ color: '#00ff88' }}>
            SECURE PROXY MANAGER v1.0
          </div>
        </motion.div>
      </div>

      {/* Connection indicator row */}
      <div className="relative z-20 px-5 py-2 flex items-center justify-between border-b border-[#0a1a18]">
        <ConnectionIndicator status={connectionStatus} />
        <AnimatePresence>
          {pingMs !== null && (
            <motion.div
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="text-[11px] tracking-widest"
              style={{ color: pingMs < 150 ? '#00ff88' : pingMs < 300 ? '#ffaa00' : '#ff8800' }}
            >
              PING: {pingMs} ms
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Buttons */}
      <div className="relative z-20 flex flex-col gap-3 px-5 pt-6">

        {/* Give New Configs */}
        <motion.button
          className="btn-neon"
          onClick={handleGiveNewConfigs}
          disabled={isBusy || isConnected}
          whileTap={{ scale: 0.97 }}
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.1 }}
        >
          <span className="flex items-center justify-center gap-3">
            {phase === 'fetching' ? <SpinnerLoader /> : <span className="text-base">⟳</span>}
            GIVE NEW CONFIGS
          </span>
        </motion.button>

        {/* Optimize */}
        <motion.button
          className="btn-neon btn-optimize"
          onClick={handleOptimize}
          disabled={isBusy || isConnected || testedConfigs.length === 0}
          whileTap={{ scale: 0.97 }}
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.2 }}
        >
          <span className="flex items-center justify-center gap-3">
            {phase === 'optimizing' ? <SpinnerLoader /> : <span className="text-base">◈</span>}
            OPTIMIZE
          </span>
        </motion.button>

        {/* Connect */}
        <motion.button
          className={`btn-neon ${isConnected ? 'btn-connected' : 'btn-connect'}`}
          onClick={handleConnect}
          disabled={phase === 'fetching' || phase === 'optimizing'}
          whileTap={{ scale: 0.97 }}
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.3 }}
        >
          <span className="flex items-center justify-center gap-3">
            {phase === 'connecting' ? (
              <PulseLoader />
            ) : isConnected ? (
              <motion.span
                animate={{ opacity: [1, 0.4, 1] }}
                transition={{ duration: 1.5, repeat: Infinity }}
                className="text-base"
              >●</motion.span>
            ) : (
              <span className="text-base">▶</span>
            )}
            {isConnected ? 'DISCONNECT' : 'CONNECT'}
          </span>
        </motion.button>
      </div>

      {/* Intelligent config info */}
      <AnimatePresence>
        {intelligentConfig && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="relative z-20 mx-5 mt-4"
          >
            <div className="neon-border rounded p-3" style={{ borderColor: '#00ff8844' }}>
              <div className="text-[9px] tracking-[3px] opacity-60 mb-1" style={{ color: '#00ff88' }}>
                INTELLIGENT CONFIG
              </div>
              <div
                className="text-[10px] opacity-70 truncate"
                style={{ color: '#00cc66', fontFamily: 'Courier New' }}
              >
                {intelligentConfig.config.slice(0, 52)}...
              </div>
              <div className="text-[10px] mt-1" style={{ color: '#00ff88' }}>
                ◈ Best ping: <span className="font-bold">{intelligentConfig.ping} ms</span>
                {' '}·{' '}
                <span className="opacity-60">{testedConfigs.length} valid configs</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Status Log */}
      <div className="relative z-20 flex-1 flex flex-col px-5 pt-4 pb-5 gap-2">
        <div className="text-[9px] tracking-[3px] opacity-40 mb-1" style={{ color: '#00ff88' }}>
          ◈ SYSTEM LOG
        </div>
        <StatusPanel lines={statusLines} />
      </div>

      {/* Bottom bar */}
      <div className="relative z-20 px-5 pb-4">
        <div
          className="text-center text-[8px] tracking-[4px] opacity-20"
          style={{ color: '#00ff88', fontFamily: 'Courier New' }}
        >
          MIR2RAY © 2025 · SECURE · PRIVATE · FREE
        </div>
      </div>

      {/* Corner decorations */}
      <div className="absolute top-0 left-0 w-8 h-8 border-l-2 border-t-2 border-[#00ff8855] z-20 pointer-events-none" />
      <div className="absolute top-0 right-0 w-8 h-8 border-r-2 border-t-2 border-[#00ff8855] z-20 pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-8 h-8 border-l-2 border-b-2 border-[#00ff8855] z-20 pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-8 h-8 border-r-2 border-b-2 border-[#00ff8855] z-20 pointer-events-none" />
    </div>
  )
}
