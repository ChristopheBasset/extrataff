import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, ESTABLISHMENT_TYPES } from '../../lib/supabase'
import AddressAutocomplete from '../shared/AddressAutocomplete'

// Première mission offerte pour toute inscription jusqu'au 31 décembre 2026 inclus (heure de Paris).
// Même date que dans la base (verrou SQL), le formulaire de mission et la page d'inscription.
const FREE_FIRST_DEADLINE = new Date('2027-01-01T00:00:00+01:00')

// Programme ambassadeurs : si le restaurateur est arrivé par le QR code / lien d'un ambassadeur
// (page /r/CODE), on rattache son établissement à cet ambassadeur juste après la création du profil.
// Le code mémorisé est valable 30 jours. Une erreur ici ne bloque jamais l'inscription.
async function attachReferralIfAny() {
  try {
    const raw = localStorage.getItem('extrataff_ref')
    if (!raw) return
    const { code, ts } = JSON.parse(raw)
    localStorage.removeItem('extrataff_ref')
    if (!code || Date.now() - ts > 30 * 24 * 60 * 60 * 1000) return
    await supabase.rpc('attach_referral', { p_code: code })
  } catch (e) {
    console.error('Rattachement ambassadeur ignoré:', e)
  }
}

export default function EstablishmentProfileForm() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const isExpress = typeof window !== 'undefined' && sessionStorage.getItem('express_flow') === '1'
  const freeOfferActive = new Date() < FREE_FIRST_DEADLINE
  
  const [formData, setFormData] = useState({
    name: '',
    type: '',
    otherType: '',
    address: '',
    city: '',
    postal_code: '',
    department: '',
    coordinates: null,
    phone: '',
    description: '',
    notif_push: true,
    notif_email: true,
  })

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
  }

  const handleAddressChange = (addressData) => {
    setFormData(prev => ({
      ...prev,
      address: addressData.address,
      city: addressData.city,
      postal_code: addressData.postcode,
      department: addressData.department,
      coordinates: addressData.coordinates
    }))
  }

  const normalizePhone = (phone) => phone.replace(/[\s\-\.]/g, '').trim()

  const checkPhoneExists = async (phone) => {
    const normalizedPhone = normalizePhone(phone)
    const { data, error } = await supabase
      .from('establishments')
      .select('id, name')
      .or(`phone.eq.${normalizedPhone},phone.eq.${phone}`)
      .limit(1)
    if (error) return false
    return data && data.length > 0
  }

  const checkAddressExists = async (address) => {
    if (!address || address.trim() === '') return false
    const { data, error } = await supabase
      .from('establishments')
      .select('id, name')
      .eq('address', address.trim())
      .limit(1)
    if (error) return false
    return data && data.length > 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const cleanPhone = formData.phone.replace(/[\s\-\.]/g, '').trim()
    if (!/^0[67]\d{8}$/.test(cleanPhone)) {
      setError('Veuillez entrer un numéro de mobile valide (06 ou 07, 10 chiffres)')
      setLoading(false)
      return
    }

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Utilisateur non connecté')

      const phoneExists = await checkPhoneExists(formData.phone)
      if (phoneExists) throw new Error('Ce numéro de téléphone est déjà associé à un établissement. Si vous êtes le propriétaire, connectez-vous avec votre compte existant.')

      const addressExists = await checkAddressExists(formData.address)
      if (addressExists) throw new Error('Cette adresse est déjà associée à un établissement. Si vous êtes le propriétaire, connectez-vous avec votre compte existant.')

      let location = 'POINT(2.3522 48.8566)'
      if (formData.coordinates && formData.coordinates.length === 2) {
        location = `POINT(${formData.coordinates[0]} ${formData.coordinates[1]})`
      }

      const finalType = isExpress ? 'autre' : (formData.type === 'autre' ? formData.otherType : formData.type)
      const normalizedPhone = normalizePhone(formData.phone)

      const { error } = await supabase
        .from('establishments')
        .insert({
          user_id: user.id,
          name: formData.name,
          type: finalType,
          address: formData.address,
          city: formData.city,
          postal_code: formData.postal_code,
          department: formData.department,
          location: location,
          phone: normalizedPhone,
          description: formData.description || null,
          subscription_status: 'freemium',
          missions_used: 0,
          trial_ends_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          notif_push: formData.notif_push,
          notif_email: formData.notif_email,
        })
        .select()
        .single()

      if (error) throw error

      await attachReferralIfAny()

      if (isExpress) {
        sessionStorage.removeItem('express_flow')
        window.location.href = '/establishment/create-mission-express'
      } else {
        alert('Profil créé avec succès ! 🎉')
        window.location.href = '/establishment'
      }
    } catch (err) {
      console.error('Erreur création profil:', err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">{isExpress ? '⚡ Dernière étape avant votre mission' : '🏪 Créer mon profil Établissement'}</h1>
          <p className="text-gray-600 mt-2">{isExpress ? 'Quelques infos sur votre établissement, puis vous postez votre mission Express.' : 'Complétez votre profil pour publier vos annonces'}</p>
        </div>

        <form onSubmit={handleSubmit} className="card space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">{error}</div>
          )}

          {/* Première mission offerte (affichée jusqu'au 31 décembre 2026) */}
          {freeOfferActive && (
            <div className="bg-amber-50 border border-amber-200 p-4 rounded-lg">
              <p className="text-amber-900 font-medium mb-1">🎁 Votre première mission est offerte</p>
              <p className="text-amber-700 text-sm">Pour toute inscription jusqu’au 31 décembre 2026, sans carte bancaire. Ensuite, 19,90 € la mission.</p>
            </div>
          )}

          {/* Informations de l'établissement */}
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Informations de l'établissement</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nom de l'établissement *</label>
                <input type="text" name="name" value={formData.name} onChange={handleChange} placeholder="Restaurant Le Gourmet" className="input" required />
              </div>

              {!isExpress && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Type d'établissement *</label>
                <select name="type" value={formData.type} onChange={handleChange} className="input" required>
                  <option value="">Sélectionnez un type</option>
                  {ESTABLISHMENT_TYPES.map(type => (
                    <option key={type.value} value={type.value}>{type.label}</option>
                  ))}
                </select>
              </div>
              )}

              {formData.type === 'autre' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Précisez le type d'établissement *</label>
                  <input type="text" name="otherType" value={formData.otherType} onChange={handleChange} placeholder="Ex: Food truck, Cave à vin, Épicerie fine..." className="input" required />
                </div>
              )}

              <AddressAutocomplete value={formData.address} onChange={handleAddressChange} label="Adresse complète *" placeholder="Tapez une adresse..." required />
              <p className="text-xs text-gray-500 -mt-2">L'adresse exacte ne sera pas affichée publiquement. Elle sert à identifier votre établissement de manière unique.</p>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Téléphone *</label>
                <input type="tel" name="phone" value={formData.phone} onChange={handleChange} placeholder="06 12 34 56 78" className="input" required />
                <p className="text-xs text-gray-500 mt-1">Numéro de mobile obligatoire (06 ou 07) — utilisé pour les notifications SMS</p>
              </div>

              {!isExpress && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description de l'établissement</label>
                <textarea name="description" value={formData.description} onChange={handleChange} rows={4} className="input" placeholder="Présentez votre établissement, votre ambiance, vos spécialités..." />
                <p className="text-xs text-gray-500 mt-1">Cette description sera visible par les talents</p>
              </div>
              )}
            </div>
          </div>

          {/* Préférences de notifications */}
          {!isExpress && (
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-1">🔔 Notifications</h2>
            <p className="text-sm text-gray-500 mb-4">Comment souhaitez-vous être informé des candidatures reçues ?</p>
            <div className="bg-gray-50 p-4 rounded-lg space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-900">Notifications Push</p>
                  <p className="text-xs text-gray-500">Alertes en temps réel sur votre mobile</p>
                </div>
                <div
                  onClick={() => setFormData(prev => ({ ...prev, notif_push: !prev.notif_push }))}
                  className={`relative w-12 h-6 rounded-full transition-colors cursor-pointer ${formData.notif_push ? 'bg-primary-600' : 'bg-gray-300'}`}
                >
                  <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${formData.notif_push ? 'translate-x-7' : 'translate-x-1'}`} />
                </div>
              </div>

              <div className="border-t border-gray-200" />

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-900">Notifications Email</p>
                  <p className="text-xs text-gray-500">Récapitulatif par email des candidatures reçues</p>
                </div>
                <div
                  onClick={() => setFormData(prev => ({ ...prev, notif_email: !prev.notif_email }))}
                  className={`relative w-12 h-6 rounded-full transition-colors cursor-pointer ${formData.notif_email ? 'bg-primary-600' : 'bg-gray-300'}`}
                >
                  <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${formData.notif_email ? 'translate-x-7' : 'translate-x-1'}`} />
                </div>
              </div>
            </div>
          </div>
          )}

          {/* Boutons */}
          <div className="flex gap-4">
            <button type="button" onClick={() => navigate('/establishment')} className="btn-secondary flex-1">Annuler</button>
            <button type="submit" disabled={loading} className="btn-primary flex-1">
              {loading ? 'Création...' : 'Créer mon établissement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
