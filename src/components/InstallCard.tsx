import { Card } from './ui'

/** Already opened from the home screen icon? */
const installed = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export default function InstallCard() {
  if (installed()) return null
  const iphone = /iphone|ipad|ipod/i.test(navigator.userAgent)
  return (
    <Card>
      <h2 className="text-lg font-extrabold">Put it on your home screen</h2>
      <p className="mt-1 text-slate-700 dark:text-slate-300">
        {iphone
          ? 'In Safari, tap Share, then Add to Home Screen. It opens full screen, like any other app.'
          : "In your browser's menu, choose Add to Home screen or Install. It opens full screen, like any other app."}
      </p>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">You'll sign in once more there. It still needs a connection.</p>
    </Card>
  )
}
