/* دخول الكابتن برقم الهاتف وكلمة المرور (استعادة الحساب بعد حذف التطبيق أو تغيير الهاتف) */
(function () {
  "use strict";
  if (!window.firebase || !firebase.apps.length || !firebase.auth) return;
  // الدخول على النسخة الأساسية حتى تعرف القواعد صاحب كتابة المحفظة
  var auth = firebase.auth(), db = firebase.firestore();

  // طلبات REST المباشرة إلى Firestore لا ترسل الهوية، فنضيفها هنا
  var plainFetch = window.fetch.bind(window);
  window.fetch = function (url, opts) {
    var u = auth.currentUser;
    if (!u || String(url).indexOf("https://firestore.googleapis.com/v1/projects/") !== 0) return plainFetch(url, opts);
    return u.getIdToken().then(function (t) {
      var o = Object.assign({}, opts);
      o.headers = Object.assign({}, o.headers, { Authorization: "Bearer " + t });
      return plainFetch(url, o);
    });
  };

  var btn = document.createElement("button");
  btn.type = "button";
  btn.style.cssText = "position:fixed;left:12px;top:calc(env(safe-area-inset-top,0px) + 70px);z-index:9000;border:0;border-radius:20px;padding:10px 14px;background:#0F172A;color:#fff;font:600 14px inherit;display:none";
  document.body.appendChild(btn);

  // الزر يظهر لكل هاتف لم تتم الموافقة عليه بعد
  var approved = false;
  function refresh() {
    var st = window.SareeCap.status();
    btn.textContent = st === "none" ? "لدي حساب — دخول" : "تأمين حسابي";
    btn.style.display = st !== "none" && approved ? "none" : "block";
  }
  var stop = null;
  auth.onAuthStateChanged(function (u) {
    approved = false;
    if (stop) { stop(); stop = null; }
    if (u) stop = db.collection("captain_devices").doc(u.uid).onSnapshot(function (d) {
      approved = d.exists && d.data().ok === true;
      refresh();
    }, function () {});
    refresh();
  });
  // لا تُعرض الطلبات على هاتف لم تتم الموافقة عليه
  function guard() {
    var app = window.CaptainApp;
    if (!app || app.guarded || !app.pushRequest) return;
    app.guarded = true;
    var push = app.pushRequest, alertBg = app.bgAlert;
    app.pushRequest = function () { return approved ? push.apply(app, arguments) : false; };
    if (alertBg) app.bgAlert = function () { if (approved) return alertBg.apply(app, arguments); };
  }
  guard();
  setInterval(guard, 500);
  refresh();
  setInterval(refresh, 3000);

  function digits(v) {
    return String(v).replace(/[٠-٩]/g, function (c) { return "٠١٢٣٤٥٦٧٨٩".indexOf(c); }).replace(/\D/g, "").replace(/^(00964|964|0)/, "");
  }

  btn.onclick = function () {
    var box = document.createElement("div");
    box.dir = "rtl";
    box.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:16px";
    var inp = "width:100%;box-sizing:border-box;margin:6px 0;padding:12px;border:1px solid #CBD5E1;border-radius:12px;font:16px inherit";
    var b = "width:100%;margin-top:8px;padding:12px;border:0;border-radius:12px;font:600 16px inherit;";
    box.innerHTML = '<div style="background:#fff;color:#0F172A;border-radius:18px;padding:18px;width:100%;max-width:360px">' +
      '<h3 style="margin:0 0 8px">حساب الكابتن</h3>' +
      '<input id="lp" inputmode="numeric" placeholder="رقم الهاتف 07XXXXXXXXX" style="' + inp + '">' +
      '<input id="lw" type="password" placeholder="كلمة المرور (8 أحرف أو أكثر)" style="' + inp + '">' +
      '<div id="lm" style="min-height:20px;color:#B91C1C;font-size:14px"></div>' +
      '<button id="li" style="' + b + 'background:#FF7A1A;color:#fff">دخول</button>' +
      '<button id="ln" style="' + b + 'background:#E2E8F0">أول مرة: إنشاء كلمة مرور</button>' +
      '<button id="lx" style="' + b + 'background:none">إغلاق</button></div>';
    document.body.appendChild(box);
    var q = function (s) { return box.querySelector(s); };
    q("#lx").onclick = function () { box.remove(); };
    q("#li").onclick = function () { go(false); };
    q("#ln").onclick = function () { go(true); };

    function say(t) { q("#lm").textContent = t; }

    async function go(isNew) {
      var n = digits(q("#lp").value), pw = q("#lw").value;
      if (!/^7\d{9}$/.test(n)) return say("اكتب رقماً صحيحاً مثل 07XXXXXXXXX");
      if (pw.length < 8) return say("كلمة المرور 8 أحرف على الأقل");
      say("لحظة…");
      try {
        var id = "cap_964" + n, cap = await db.collection("captains").doc(id).get();
        if (!cap.exists) { // الحسابات القديمة محفوظة بصيغة 07
          var old = await db.collection("captains").doc("cap_0" + n).get();
          if (old.exists) { id = "cap_0" + n; cap = old; }
        }
        if (!cap.exists) return say("لا يوجد حساب كابتن بهذا الرقم، سجّل أولاً");
        var email = "cap" + n + "@captain.saree.app";
        var cred = isNew ? await auth.createUserWithEmailAndPassword(email, pw) : await auth.signInWithEmailAndPassword(email, pw);
        var ref = db.collection("captain_devices").doc(cred.user.uid), link = await ref.get();
        if (!link.exists) {
          await ref.set({ capId: id, ok: false, createdAt: Date.now() });
          return say("أُرسل طلبك للإدارة. بعد الموافقة اضغط «دخول»");
        }
        if (link.data().capId !== id) return say("هذا الدخول مرتبط بحساب آخر، راجع الإدارة");
        if (!link.data().ok) return say("بانتظار موافقة الإدارة");
        approved = true;
        if (window.SareeCap.status() !== "none") { box.remove(); return refresh(); }
        var c = cap.data();
        window.SareeCap.restore({ name: c.name, phone: c.phone, cid: id },
          { name: c.name, phone: c.phone, car: c.car, year: c.year, plate: c.plate },
          c.status === "active" ? "approved" : c.status === "suspended" ? "rejected" : c.status);
      } catch (e) {
        var m = { "auth/email-already-in-use": "لهذا الرقم كلمة مرور من قبل، اضغط «دخول»",
          "auth/invalid-credential": "الرقم أو كلمة المرور غير صحيحة", "auth/wrong-password": "كلمة المرور غير صحيحة",
          "auth/user-not-found": "لا توجد كلمة مرور لهذا الرقم، اضغط «أول مرة»", "auth/too-many-requests": "محاولات كثيرة، انتظر قليلاً" };
        say(m[e.code] || "تعذر الدخول [" + (e.code || "?") + "]");
      }
    }
  };
})();
