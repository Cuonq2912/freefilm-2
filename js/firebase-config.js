const firebaseConfig = {
  apiKey: "AIzaSyAmJe7lhNlGOXowl2ILqzOXc0X5CnqqaNg",
  authDomain: "freefilm-pd.firebaseapp.com",
  projectId: "freefilm-pd",
  storageBucket: "freefilm-pd.firebasestorage.app",
  messagingSenderId: "481348896411",
  appId: "1:481348896411:web:5fd18773854ba0ade8e83e"
};

let firebaseBundlePromise = null;

export function loadFirebase() {
  if (!firebaseBundlePromise) {
    firebaseBundlePromise = Promise.all([
      import("https://www.gstatic.com/firebasejs/12.15.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/12.15.0/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/12.15.0/firebase-firestore.js")
    ]).then(([appMod, authMod, fsMod]) => {
      const app = appMod.initializeApp(firebaseConfig);
      const auth = authMod.getAuth(app);
      const db = fsMod.getFirestore(app);
      const googleProvider = new authMod.GoogleAuthProvider();
      return {
        app,
        auth,
        db,
        googleProvider,
        signInWithPopup: authMod.signInWithPopup,
        signInWithRedirect: authMod.signInWithRedirect,
        getRedirectResult: authMod.getRedirectResult,
        signOut: authMod.signOut,
        onAuthStateChanged: authMod.onAuthStateChanged,
        doc: fsMod.doc,
        setDoc: fsMod.setDoc,
        getDoc: fsMod.getDoc,
        collection: fsMod.collection,
        getDocs: fsMod.getDocs,
        deleteDoc: fsMod.deleteDoc,
        writeBatch: fsMod.writeBatch,
        query: fsMod.query,
        orderBy: fsMod.orderBy,
        limit: fsMod.limit,
        getCountFromServer: fsMod.getCountFromServer
      };
    }).catch((err) => {
      firebaseBundlePromise = null;
      throw err;
    });
  }
  return firebaseBundlePromise;
}

export async function trimCloudCollection(uid, name, max) {
  if (!uid || !Number.isInteger(max) || max < 1) return [];
  const fb = await loadFirebase();
  const col = fb.collection(fb.db, `users/${uid}/${name}`);
  const countSnap = await fb.getCountFromServer(col);
  let remaining = countSnap.data().count - max;
  const removed = [];
  while (remaining > 0) {
    const snap = await fb.getDocs(fb.query(col, fb.orderBy('timestamp', 'asc'), fb.limit(Math.min(remaining, 400))));
    if (snap.empty) break;
    const batch = fb.writeBatch(fb.db);
    snap.forEach((d) => {
      batch.delete(d.ref);
      removed.push(d.id);
    });
    await batch.commit();
    remaining -= snap.size;
  }
  return removed;
}
