import './styles.css'
export const metadata = {
  title: 'AutoMate',
  description: 'Сроки обслуживания, напоминания и документы автомобиля',
  appleWebApp: { capable: true, title: 'AutoMate' },
}
export const viewport = { themeColor: '#ffffff', viewportFit: 'cover' }
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{const mode=localStorage.getItem("appearance");if(mode==="light"||mode==="dark")document.documentElement.dataset.theme=mode}catch{}`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  )
}
