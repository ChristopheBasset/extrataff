import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'

// Page ouverte quand un restaurateur scanne le QR code (ou clique sur le lien) d'un ambassadeur : /r/CODE
// Elle mémorise le code, puis invite à créer le compte. Le rattachement à l'ambassadeur
// est fait à la création du profil établissement (voir EstablishmentProfileForm).
export default function ReferralLanding() {
  const { code } = useParams()
  const cleanCode = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)

  useEffect(() => {
    if (!cleanCode) return
    try {
      localStorage.setItem('extrataff_ref', JSON.stringify({ code: cleanCode, ts: Date.now() }))
    } catch (e) {
      console.error('Impossible de mémoriser le code ambassadeur:', e)
    }
  }, [cleanCode])

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-8">
      <div className="max-w-md w-full">
        <div className="card text-center space-y-5">
          <div className="text-5xl">🍽️</div>
          <h1 className="text-2xl font-bold text-gray-900">Bienvenue sur ExtraTaff</h1>
          <p className="text-gray-600">
            Restaurants, bars, hôtels : trouvez rapidement des extras disponibles près de chez vous.
          </p>
          <p className="text-sm text-gray-500 bg-gray-50 rounded-lg p-3">
            Vous avez été invité par un ambassadeur ExtraTaff.
          </p>

          <div className="space-y-3">
            <Link to="/register" className="btn-primary block w-full text-center">
              Créer mon compte établissement
            </Link>
            <Link to="/login" className="btn-secondary block w-full text-center">
              J'ai déjà un compte
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
