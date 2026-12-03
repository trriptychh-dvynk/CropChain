import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { verifyUrl } from '../lib/format'

export function QR({ code, size = 160, caption = true }: { code: string; size?: number; caption?: boolean }) {
  const [src, setSrc] = useState('')
  const url = verifyUrl(code)
  useEffect(() => {
    QRCode.toDataURL(url, { width: size * 2, margin: 1, color: { dark: '#0F2A1E', light: '#FFFFFF' } }).then(setSrc)
  }, [url, size])
  return (
    <div className="inline-flex flex-col items-center">
      <div className="rounded-xl bg-white p-2 ring-1 ring-forest-900/10">
        {src ? <img src={src} width={size} height={size} alt={`QR code to verify ${code}`} /> : <div style={{ width: size, height: size }} />}
      </div>
      {caption && (
        <a href={url} className="mt-2 text-center text-xs text-forest-700 hover:underline">
          Scan to verify · <span className="font-mono">{code}</span>
        </a>
      )}
    </div>
  )
}
