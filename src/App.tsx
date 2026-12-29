import { Features } from './sections/Features'
import { Faq } from './sections/Faq'
import { FinalCta, Footer } from './sections/FinalCta'
import { Hero } from './sections/Hero'
import { HowItWorks } from './sections/HowItWorks'
import { Nav } from './sections/Nav'
import { Pricing } from './sections/Pricing'
import { Screens } from './sections/Screens'

export function App() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <Features />
        <Screens />
        <HowItWorks />
        <Pricing />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </>
  )
}
