/* PimentaFin - firebase.js : Firebase/Firestore config + auth anônimo
 *
 * Regras: users/{uid}/{collection}/{docId}  (request.auth != null && request.auth.uid == uid)
 * Cada item = 1 documento com id, updatedAt, deletedAt (soft delete + merge por updatedAt).
 */
(() => {
  const firebaseConfig = {
    apiKey: "AIzaSyAN0VyyHZN2IRIzNEzA-oqQeZp-kqcgDqQ",
    authDomain: "pimentafin.firebaseapp.com",
    projectId: "pimentafin",
    storageBucket: "pimentafin.firebasestorage.app",
    messagingSenderId: "9144165425",
    appId: "1:9144165425:web:90148f8576ccfa810b6110"
  };

  let app = null;
  let auth = null;
  let db = null;
  let uid = null;
  let readyPromise = null;

  function init() {
    try {
      if (typeof firebase === 'undefined') {
        readyPromise = Promise.reject(new Error('Firebase SDK não carregado'));
        console.warn('[PimentaFin/firebase] Firebase SDK não carregado');
        return readyPromise;
      }
      if (!app) {
        app = firebase.initializeApp(firebaseConfig);
        auth = firebase.auth();
        db = firebase.firestore();
        auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
      }
      const stored = localStorage.getItem('pimentafin_firebase_uid');
      if (stored) {
        uid = stored;
        readyPromise = Promise.resolve();
      } else {
        readyPromise = auth.signInAnonymously()
          .then((userCred) => {
            uid = userCred.user.uid;
            localStorage.setItem('pimentafin_firebase_uid', uid);
          })
          .catch((err) => {
            console.warn('[PimentaFin/firebase] signInAnonymously falhou:', err);
            uid = null;
          });
      }
    } catch (err) {
      console.warn('[PimentaFin/firebase] init falhou:', err);
      readyPromise = Promise.reject(err);
    }
    return readyPromise;
  }

  function collectionPath(c) {
    return uid ? `users/${uid}/${c}` : null;
  }

  window.PF = window.PF || {};
  PF.firebase = {
    get app() { return app; },
    get auth() { return auth; },
    get db() { return db; },
    get uid() { return uid; },
    get ready() { return readyPromise || init(); },
    init,
    collectionPath,
  };
})();
