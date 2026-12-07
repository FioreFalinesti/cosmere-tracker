import { collection, query, orderBy as fbOrderBy, doc, updateDoc, onSnapshot } from 'firebase/firestore'

// Creates a reactive { items, initialized, init } trio backed by a Firestore
// collection, kept live via a single onSnapshot listener (whose first
// snapshot doubles as the initial load), with beforeunload cleanup. Shared by
// every settings/data composable so this boilerplate isn't hand-copied per
// collection. init() memoizes its in-flight promise so components that call
// it concurrently on mount share one listener instead of each opening their own.
export function firestoreCollectionLoader(collectionName, { orderByField } = {}) {
  const items = ref([])
  const initialized = ref(false)
  let unsubscribe = null
  let initPromise = null

  function collectionRef(db) {
    return orderByField
      ? query(collection(db, collectionName), fbOrderBy(orderByField))
      : collection(db, collectionName)
  }

  function init() {
    if (initPromise) return initPromise
    initPromise = new Promise((resolve, reject) => {
      unsubscribe = onSnapshot(
        collectionRef(useFirestore()),
        (snap) => {
          items.value = snap.docs.map(d => ({ slug: d.id, ...d.data() }))
          if (!initialized.value) { initialized.value = true; resolve() }
        },
        (err) => {
          console.error(`[${collectionName} snapshot]`, err)
          // A failed first load clears the memo so a later init() can retry.
          if (!initialized.value) { initPromise = null; reject(err) }
        }
      )
    })
    if (typeof window !== 'undefined') window.addEventListener('beforeunload', () => unsubscribe?.(), { once: true })
    return initPromise
  }

  return { items, initialized, init }
}

// Returns a setter that patches one field on an item (by slug) both locally
// and in Firestore — the "find → mutate → updateDoc" shape every per-field
// setter across the settings composables shares. `transform` lets a setter
// coerce the incoming value (e.g. `?? null`) before it's stored either place.
export function makeFieldSetter(items, collectionName, field, transform = v => v) {
  return async function (slug, value) {
    const stored = transform(value)
    const item = items.value.find(i => i.slug === slug)
    if (item) item[field] = stored
    const db = useFirestore()
    await updateDoc(doc(db, collectionName, slug), { [field]: stored })
  }
}

// Same shape as makeFieldSetter, but for a field that holds a { [key]: value }
// map (e.g. a planet's per-moon satellite_types) — patches one key of the map.
export function makeMapFieldSetter(items, collectionName, field) {
  return async function (slug, key, value) {
    const item = items.value.find(i => i.slug === slug)
    if (!item) return
    const map = { ...(item[field] ?? {}), [key]: value }
    item[field] = map
    const db = useFirestore()
    await updateDoc(doc(db, collectionName, slug), { [field]: map })
  }
}
