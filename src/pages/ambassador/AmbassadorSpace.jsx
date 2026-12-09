import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { QRCodeCanvas } from 'qrcode.react'
import { supabase } from '../../lib/supabase'

// Version des conditions acceptées (enregistrée avec la date d'acceptation).
// Si tu modifies le texte des conditions plus tard, passe à 'v2'.
const TERMS_VERSION = 'v1'

// Adresse publique utilisée dans le QR code et le lien partagé
const PUBLIC_URL = 'https://extrataff.fr'

const LEGAL_STATUSES = [
  { value: 'auto-entrepreneur', label: 'Auto-entrepreneur / micro-entrepreneur' },
  { value: 'EURL', label: 'EURL' },
  { value: 'SASU', label: 'SASU' },
  { value: 'autre', label: 'Autre (société, profession libérale…)' },
]

const TERMS = [
  {
    title: '1. Le principe',
    text: "Vous présentez ExtraTaff à des établissements (restaurants, bars, hôtels…). Quand l'un d'eux s'inscrit grâce à votre QR code ou votre lien, puis paie, vous touchez une commission. Vous agissez en toute indépendance : aucun lien de subordination, aucun horaire, aucun objectif imposé, aucune exclusivité. Vous n'avez aucun pouvoir pour représenter ExtraTaff, conclure un contrat ou encaisser un paiement : le restaurateur s'inscrit et paie lui-même en ligne.",
  },
  {
    title: '2. Votre statut',
    text: "Pour être rémunéré, vous devez exercer en indépendant (auto-entrepreneur, EURL, SASU ou autre statut) et disposer d'un numéro SIRET. Vous pouvez utiliser votre QR code dès maintenant, mais vos commissions ne sont versées qu'une fois votre statut et votre SIRET renseignés dans votre espace.",
  },
  {
    title: '3. Votre rémunération',
    text: "• 30 % du montant HT encaissé sur les packs de 3 missions et sur les abonnements annuels.\n• 5 € pour chaque mission à l'unité payée (une mission offerte ne donne pas droit à ces 5 €).\n• 5 € de prime, une seule fois, pour chaque établissement qui prend un premier pack ou un abonnement.\nLes commissions sont calculées sur les sommes effectivement encaissées, hors taxes, pendant 12 mois à compter du premier paiement de l'établissement. Si l'établissement résilie son abonnement, la rémunération correspondante s'arrête. Si un paiement est intégralement remboursé, la commission liée est annulée.",
  },
  {
    title: '4. Rattachement des établissements',
    text: "Un établissement est rattaché à l'ambassadeur dont le QR code, le lien ou le code a été utilisé lors de son inscription. Le premier ambassadeur reste attribué : aucun rattachement n'est possible après coup. L'auto-parrainage (votre propre établissement) n'est pas autorisé.",
  },
  {
    title: '5. Paiement',
    text: "Les commissions sont versées chaque trimestre, après encaissement du paiement de l'établissement, sur présentation de votre facture. Si vous êtes en franchise de TVA, mentionnez « TVA non applicable, article 293 B du CGI ». Un minimum de 30 € est requis pour déclencher un versement ; en dessous, le montant est reporté au trimestre suivant. Le règlement intervient dans les 30 jours suivant la réception d'une facture conforme.",
  },
  {
    title: '5 bis. Suivi',
    text: "Votre tableau de bord indique vos établissements, les montants et l'état de chaque commission : en attente, payable ou payée. Les noms et villes des établissements sont confidentiels : ne les diffusez pas.",
  },
  {
    title: '6. Règles à respecter',
    text: "• Présentez ExtraTaff avec exactitude : les prix et conditions sont ceux affichés sur extrataff.fr. Aucune promesse mensongère.\n• Pas de démarchage abusif ni d'envoi massif de SMS ou d'e-mails non sollicités. Respectez la réglementation sur la prospection et la protection des données personnelles.\n• N'utilisez le nom et le logo ExtraTaff que sur les supports fournis.\n• Ne créez pas de faux comptes et n'incitez pas à de fausses inscriptions ou de faux paiements. Toute fraude entraîne la suppression des commissions concernées et la suspension de votre compte ambassadeur.",
  },
  {
    title: '7. Évolution et fin du programme',
    text: "Vous pouvez arrêter à tout moment. ExtraTaff peut faire évoluer le barème pour l'avenir, avec un préavis de 30 jours ; les commissions déjà acquises restent dues. ExtraTaff peut suspendre un compte en cas de manquement aux règles ci-dessus. Les présentes conditions sont soumises au droit français.",
  },
]

const euros = (cents) =>
  ((Number(cents) || 0) / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })

const formatDate = (date) =>
  date
    ? new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
    : '-'

export default function AmbassadorSpace() {
  const navigate = useNavigate()
  const qrRef = useRef(null)

  const [loading, setLoading] = useState(true)
  const [ambassador, setAmbassador] = useState(null)
  const [referrals, setReferrals] = useState([])
  const [error, setError] = useState(null)

  const [accepted, setAccepted] = useState(false)
  const [saving, setSaving] = useState(false)

  const [billing, setBilling] = useState({ legal_status: '', company_name: '', siret: '' })
  const [editBilling, setEditBilling] = useState(false)
  const [billingSaving, setBillingSaving] = useState(false)
  const [billingMsg, setBillingMsg] = useState(null)

  const [copied, setCopied] = useState(false)

  useEffect(() => {
    load()
  }, [])

  const load = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: amb, error: ambError } = await supabase
        .from('ambassadors')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle()
      if (ambError) throw ambError

      setAmbassador(amb || null)

      if (amb) {
        setBilling({
          legal_status: amb.legal_status || '',
          company_name: amb.company_name || '',
          siret: amb.siret || '',
        })
        const { data: refs, error: refError } = await supabase.rpc('my_ambassador_referrals')
        if (refError) throw refError
        setReferrals(refs || [])
      }
    } catch (err) {
      console.error('Erreur chargement espace ambassadeur:', err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleBecome = async () => {
    setSaving(true)
    setError(null)
    try {
      const { error: rpcError } = await supabase.rpc('become_ambassador', {
        p_terms_version: TERMS_VERSION,
      })
      if (rpcError) throw rpcError
      await load()
    } catch (err) {
      console.error('Erreur inscription ambassadeur:', err)
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleBillingSave = async (e) => {
    e.preventDefault()
    setBillingSaving(true)
    setBillingMsg(null)
    try {
      const { error: rpcError } = await supabase.rpc('update_ambassador_billing', {
        p_legal_status: billing.legal_status,
        p_company_name: billing.company_name,
        p_siret: billing.siret,
      })
      if (rpcError) throw rpcError
      setBillingMsg({ type: 'ok', text: 'Informations enregistrées ✓' })
      setEditBilling(false)
      await load()
    } catch (err) {
      setBillingMsg({ type: 'error', text: err.message })
    } finally {
      setBillingSaving(false)
    }
  }

  const referralUrl = ambassador ? `${PUBLIC_URL}/r/${ambassador.code}` : ''

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(referralUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      alert(referralUrl)
    }
  }

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'ExtraTaff',
          text: 'Trouvez rapidement des extras pour votre établissement avec ExtraTaff :',
          url: referralUrl,
        })
      } catch (err) {
        // partage annulé : rien à faire
      }
    } else {
      handleCopy()
    }
  }

  const handleDownloadQr = () => {
    const canvas = qrRef.current?.querySelector('canvas')
    if (!canvas) return
    const a = document.createElement('a')
    a.href = canvas.toDataURL('image/png')
    a.download = `qr-extrataff-${ambassador.code}.png`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  // Totaux du tableau de bord
  const totals = referrals.reduce(
    (acc, r) => ({
      earned: acc.earned + Number(r.earned_cents || 0),
      pending: acc.pending + Number(r.pending_cents || 0),
      payable: acc.payable + Number(r.payable_cents || 0),
      paid: acc.paid + Number(r.paid_cents || 0),
    }),
    { earned: 0, pending: 0, payable: 0, paid: 0 }
  )

  const billingComplete = ambassador && ambassador.siret && ambassador.legal_status

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* En-tête */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-3xl mx-auto px-4 py-4">
          <button
            onClick={() => navigate('/talent')}
            className="flex items-center gap-2 text-gray-600 hover:text-gray-900"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
            </svg>
            Retour
          </button>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        <h1 className="text-2xl font-bold text-gray-900">🤝 Programme ambassadeurs</h1>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">{error}</div>
        )}

        {/* ================= PAS ENCORE AMBASSADEUR ================= */}
        {!ambassador && (
          <>
            <div className="rounded-2xl p-6 bg-gradient-to-r from-primary-500 to-primary-600 text-white">
              <p className="text-xl font-bold mb-2">Gagnez de l'argent en parlant d'ExtraTaff</p>
              <p className="opacity-90">
                Vous connaissez des restaurants, bars ou hôtels ? Faites-leur découvrir ExtraTaff et touchez une
                commission sur ce qu'ils paient.
              </p>
              <ul className="mt-4 space-y-1 text-sm">
                <li>💶 30 % du montant HT sur les packs et les abonnements annuels</li>
                <li>💶 5 € pour chaque mission à l'unité payée</li>
                <li>🎁 5 € de prime pour chaque restaurant qui prend un pack ou un abonnement</li>
                <li>📱 Un QR code personnel sur votre téléphone, un tableau de bord pour suivre vos gains</li>
              </ul>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h2 className="text-lg font-semibold text-gray-900 mb-3">Conditions du programme</h2>
              <div className="max-h-80 overflow-y-auto pr-2 space-y-4 text-sm text-gray-700 border border-gray-100 rounded-lg p-4 bg-gray-50">
                {TERMS.map((t) => (
                  <div key={t.title}>
                    <p className="font-semibold text-gray-900 mb-1">{t.title}</p>
                    <p className="whitespace-pre-line">{t.text}</p>
                  </div>
                ))}
              </div>

              <label className="flex items-start gap-3 mt-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => setAccepted(e.target.checked)}
                  className="mt-1 w-4 h-4 text-primary-600 border-gray-300 rounded"
                />
                <span className="text-sm text-gray-800">
                  J'ai lu et j'accepte les conditions du programme ambassadeurs ExtraTaff.
                </span>
              </label>

              <button
                onClick={handleBecome}
                disabled={!accepted || saving}
                className="btn-primary w-full mt-4"
              >
                {saving ? 'Création de votre espace...' : 'Devenir ambassadeur et obtenir mon QR code'}
              </button>
            </div>
          </>
        )}

        {/* ================= AMBASSADEUR ================= */}
        {ambassador && (
          <>
            {/* QR code */}
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h2 className="text-lg font-semibold text-gray-900 mb-1">Votre QR code</h2>
              <p className="text-sm text-gray-500 mb-4">
                Montrez-le au restaurateur : il le scanne avec son téléphone, crée son compte et paie lui-même en ligne.
              </p>

              <div className="flex flex-col sm:flex-row items-center gap-6">
                <div ref={qrRef} className="bg-white p-3 border border-gray-200 rounded-xl">
                  <QRCodeCanvas value={referralUrl} size={200} level="M" includeMargin={true} />
                </div>

                <div className="flex-1 w-full space-y-3">
                  <div>
                    <p className="text-xs text-gray-500">Votre code ambassadeur</p>
                    <p className="text-2xl font-bold tracking-widest text-gray-900">{ambassador.code}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Votre lien personnel</p>
                    <p className="text-sm text-primary-700 break-all">{referralUrl}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={handleShare} className="btn-primary text-sm">Partager le lien</button>
                    <button onClick={handleCopy} className="btn-secondary text-sm">
                      {copied ? 'Copié ✓' : 'Copier le lien'}
                    </button>
                    <button onClick={handleDownloadQr} className="btn-secondary text-sm">Télécharger le QR code</button>
                  </div>
                </div>
              </div>
            </div>

            {/* Statut et SIRET */}
            {editBilling ? (
              <form onSubmit={handleBillingSave} className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-4">
                <div>
                  <h2 className="text-lg font-semibold text-amber-900">
                    {billingComplete ? 'Modifier mes informations de facturation' : 'À compléter pour être payé'}
                  </h2>
                  <p className="text-sm text-amber-800 mt-1">
                    Vos commissions s'accumulent déjà, mais elles ne pourront être versées qu'une fois votre statut et
                    votre SIRET renseignés.
                  </p>
                </div>

                {billingMsg && billingMsg.type === 'error' && (
                  <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded text-sm">
                    {billingMsg.text}
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Statut *</label>
                  <select
                    value={billing.legal_status}
                    onChange={(e) => setBilling((b) => ({ ...b, legal_status: e.target.value }))}
                    className="input"
                    required
                  >
                    <option value="">Sélectionnez votre statut</option>
                    {LEGAL_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                  <p className="text-xs text-gray-500 mt-1">
                    Pas encore de statut ? Créer une micro-entreprise est gratuit et se fait en ligne sur autoentrepreneur.urssaf.fr.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Nom de l'entreprise (optionnel)</label>
                  <input
                    type="text"
                    value={billing.company_name}
                    onChange={(e) => setBilling((b) => ({ ...b, company_name: e.target.value }))}
                    className="input"
                    placeholder="Ex : Dupont Conseil"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Numéro SIRET (14 chiffres) *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={billing.siret}
                    onChange={(e) => setBilling((b) => ({ ...b, siret: e.target.value }))}
                    className="input"
                    placeholder="123 456 789 00012"
                    required
                  />
                </div>

                <div className="flex gap-3">
                  <button type="button" onClick={() => setEditBilling(false)} className="btn-secondary flex-1">
                    Annuler
                  </button>
                  <button type="submit" disabled={billingSaving} className="btn-primary flex-1">
                    {billingSaving ? 'Enregistrement...' : 'Enregistrer'}
                  </button>
                </div>
              </form>
            ) : !billingComplete ? (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-amber-900">Statut et SIRET à renseigner avant votre premier paiement</p>
                  <p className="text-sm text-amber-800">
                    Rien d'obligatoire pour l'instant : votre QR code fonctionne et vos commissions s'accumulent déjà.
                  </p>
                </div>
                <button
                  onClick={() => setEditBilling(true)}
                  className="shrink-0 text-primary-700 hover:text-primary-900 text-sm font-semibold"
                >
                  Renseigner
                </button>
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-gray-200 p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-gray-900">Informations de facturation ✓</p>
                  <p className="text-sm text-gray-500">
                    {ambassador.legal_status}
                    {ambassador.company_name ? ` · ${ambassador.company_name}` : ''} · SIRET {ambassador.siret}
                  </p>
                  {billingMsg && billingMsg.type === 'ok' && (
                    <p className="text-sm text-green-700 mt-1">{billingMsg.text}</p>
                  )}
                </div>
                <button onClick={() => setEditBilling(true)} className="text-primary-600 hover:text-primary-800 text-sm font-medium">
                  Modifier
                </button>
              </div>
            )}

            {/* Totaux */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-white rounded-xl border border-gray-200 p-4">
                <p className="text-xs text-gray-500">Total gagné</p>
                <p className="text-xl font-bold text-gray-900">{euros(totals.earned)}</p>
              </div>
              <div className="bg-white rounded-xl border border-gray-200 p-4">
                <p className="text-xs text-gray-500">En attente</p>
                <p className="text-xl font-bold text-amber-600">{euros(totals.pending)}</p>
              </div>
              <div className="bg-white rounded-xl border border-gray-200 p-4">
                <p className="text-xs text-gray-500">Payable</p>
                <p className="text-xl font-bold text-primary-600">{euros(totals.payable)}</p>
              </div>
              <div className="bg-white rounded-xl border border-gray-200 p-4">
                <p className="text-xs text-gray-500">Déjà payé</p>
                <p className="text-xl font-bold text-green-600">{euros(totals.paid)}</p>
              </div>
            </div>
            <p className="text-xs text-gray-500 -mt-3">
              Versement chaque trimestre, sur facture, à partir de 30 € (en dessous, le montant est reporté).
            </p>

            {/* Établissements */}
            <div className="bg-white rounded-xl border border-gray-200">
              <div className="p-4 border-b border-gray-100">
                <h2 className="text-lg font-semibold text-gray-900">Vos établissements ({referrals.length})</h2>
              </div>

              {referrals.length === 0 ? (
                <p className="p-6 text-center text-sm text-gray-500">
                  Aucun établissement pour le moment. Faites scanner votre QR code à un restaurateur : il apparaîtra ici
                  dès son inscription.
                </p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {referrals.map((r, i) => (
                    <div key={i} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-medium text-gray-900">{r.establishment_name}</p>
                        <p className="text-sm text-gray-500">
                          {r.city ? `${r.city} · ` : ''}inscrit le {formatDate(r.referred_at)}
                        </p>
                        <p className="text-xs mt-1">
                          {r.first_paid_at ? (
                            <span className="text-green-700">1er paiement le {formatDate(r.first_paid_at)}</span>
                          ) : (
                            <span className="text-amber-700">Pas encore de paiement</span>
                          )}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-gray-900">{euros(r.earned_cents)}</p>
                        <p className="text-xs text-gray-500">gagnés</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Rappel des conditions */}
            <details className="bg-white rounded-xl border border-gray-200 p-4">
              <summary className="cursor-pointer font-medium text-gray-900">Relire les conditions du programme</summary>
              <div className="mt-4 space-y-4 text-sm text-gray-700">
                {TERMS.map((t) => (
                  <div key={t.title}>
                    <p className="font-semibold text-gray-900 mb-1">{t.title}</p>
                    <p className="whitespace-pre-line">{t.text}</p>
                  </div>
                ))}
                <p className="text-xs text-gray-500">
                  Conditions acceptées le {formatDate(ambassador.terms_accepted_at)} (version {ambassador.terms_version}).
                </p>
              </div>
            </details>
          </>
        )}
      </div>
    </div>
  )
}
