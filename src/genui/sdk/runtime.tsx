import * as React from 'react'
import * as jsx from 'react/jsx-runtime'
import { createRoot } from 'react-dom/client'
import { createUI } from './ui'

// Only the static bootstrap enters srcdoc. The course arrives on a private port.
const channel = new MessageChannel()
const port = channel.port1
parent.postMessage('reflectio-lab-v1', '*', [channel.port2])
port.onmessage = ({ data }) => {
  port.onmessage = null
  const ui = createUI(data.state, port)
  const module = { exports: {} as { default?: React.ComponentType } }
  Object.assign(window, {
    module,
    exports: module.exports,
    require(name: string) {
      if (name === 'react') return React
      if (name === 'react/jsx-runtime') return jsx
      if (name === '@reflectio/ui') return ui
      throw new Error('未対応のモジュール')
    },
  })
  const fail = () => port.postMessage('error')
  window.addEventListener('error', fail)
  window.addEventListener('unhandledrejection', fail)
  const script = document.createElement('script')
  script.textContent = data.code
  document.body.append(script)
  const Lab = module.exports.default
  if (!Lab) return fail()
  const element = React.createElement(Lab)
  function App() {
    React.useEffect(() => {
      const reportSize = () =>
        port.postMessage({
          type: 'size',
          width: window.innerWidth,
          height: window.innerHeight,
          content: Math.ceil(document.body.getBoundingClientRect().height),
        })
      const observer = new ResizeObserver(reportSize)
      observer.observe(document.body)
      window.addEventListener('resize', reportSize)
      reportSize()
      port.postMessage('ready')
      return () => {
        observer.disconnect()
        window.removeEventListener('resize', reportSize)
      }
    }, [])
    return element
  }
  createRoot(document.getElementById('root')!, {
    onUncaughtError: fail,
  }).render(<App />)
}
