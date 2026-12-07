import { doc, setDoc, onSnapshot } from 'firebase/firestore'

const NOTES_DOC_ID = 'main'
const content = ref('')
let initialized = false
let unsubscribe = null
let initPromise = null

export function useAdminNotes() {
  // Same pattern as firestoreCollectionLoader: one listener, whose first
  // snapshot is the initial load; concurrent callers share the promise.
  function init() {
    if (initPromise) return initPromise
    initPromise = new Promise((resolve, reject) => {
      const docRef = doc(useFirestore(), ADMIN_NOTES_COLLECTION, NOTES_DOC_ID)
      unsubscribe = onSnapshot(
        docRef,
        (s) => {
          content.value = s.data()?.content ?? ''
          if (!initialized) { initialized = true; resolve() }
        },
        (err) => {
          console.error('[admin_notes snapshot]', err)
          if (!initialized) { initPromise = null; reject(err) }
        }
      )
    })
    if (typeof window !== 'undefined') window.addEventListener('beforeunload', () => unsubscribe?.(), { once: true })
    return initPromise
  }

  async function saveNotes(value) {
    content.value = value
    const db = useFirestore()
    await setDoc(doc(db, ADMIN_NOTES_COLLECTION, NOTES_DOC_ID), { content: value })
  }

  return { content, init, saveNotes }
}
