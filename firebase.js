/* PimentaFin - firebase.js : Firebase (login Google + Firestore)
 * Regras: users/{uid}/** somente para o próprio usuário.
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

  let auth = null;
  let db = null;
  try {
    firebase.initializeApp(firebaseConfig);
    auth = firebase.auth();
    db = firebase.firestore();
  } catch (err) {
    console.warn('[PimentaFin/firebase] init falhou:', err);
  }

  function login() {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return auth.signInWithPopup(provider);
  }

  window.PF = window.PF || {};
  PF.firebase = {
    get auth() { return auth; },
    get db() { return db; },
    get uid() { return auth && auth.currentUser ? auth.currentUser.uid : null; },
    login,
    logout: () => auth.signOut(),
  };
})();
