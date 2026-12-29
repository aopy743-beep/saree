/* لوحة الإدارة: الموافقة على طلبات دخول الكباتن */
(function () {
  "use strict";
  var btn = document.createElement("button"), pending = [], started = false;
  btn.type = "button";
  btn.style.cssText = "position:fixed;left:12px;bottom:90px;z-index:9000;border:0;border-radius:20px;padding:12px 16px;background:#0F172A;color:#fff;font:600 14px inherit;display:none";
  document.body.appendChild(btn);

  var wait = setInterval(function () {
    if (started || !window.firebase || !firebase.apps.length) return;
    started = true; clearInterval(wait);
    var unsub = null;
    firebase.auth().onAuthStateChanged(function (u) {
      if (unsub) { unsub(); unsub = null; }
      btn.style.display = "none";
      if (!u) return;
      unsub = firebase.firestore().collection("captain_devices").where("ok", "==", false).onSnapshot(function (s) {
        pending = s.docs;
        btn.textContent = "طلبات الدخول (" + s.size + ")";
        btn.style.display = s.size ? "block" : "none";
      }, function () {});
    });
  }, 1000);

  btn.onclick = async function () {
    for (var i = 0; i < pending.length; i++) {
      var d = pending[i], c = (await firebase.firestore().collection("captains").doc(d.data().capId).get()).data() || {};
      if (confirm("طلب دخول للكابتن:\n" + c.name + "\n" + c.phone + "\n\nاتصل به للتأكد أنه هو من طلب.\nهل توافق؟")) await d.ref.update({ ok: true });
      else if (confirm("هل ترفض الطلب وتحذفه؟")) await d.ref.delete();
    }
  };
})();
