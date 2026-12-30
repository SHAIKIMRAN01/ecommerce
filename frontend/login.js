document.addEventListener("DOMContentLoaded", () => {
  const face = document.getElementById("bearFace");
  const eyes = document.getElementById("bearEyes");
  const leftEye = document.querySelector(".eye--left");

  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const toggleBtn = document.getElementById("togglePassword");
  const loginBtn = document.getElementById("loginBtn");
  const msg = document.getElementById("loginMsg");

  emailInput.addEventListener("focus", () => {
    document.addEventListener("mousemove", trackEyes);
  });

  emailInput.addEventListener("blur", () => {
    document.removeEventListener("mousemove", trackEyes);
    face.style.setProperty("--rotate-head", "0deg");
  });

  function trackEyes(e) {
    const x = window.innerWidth / 2;
    const delta = (e.clientX - x) / x;
    const rotate = Math.max(-10, Math.min(10, delta * 10));
    face.style.setProperty("--rotate-head", `${rotate}deg`);
  }

  passwordInput.addEventListener("focus", () => {
    eyes.classList.add("closed");
    face.style.setProperty("--rotate-head", "0deg");
  });

  passwordInput.addEventListener("blur", () => {
    if (passwordInput.type === "text") {
      eyes.classList.remove("closed");
    }
  });

  toggleBtn.addEventListener("click", () => {
    if (passwordInput.type === "password") {
      passwordInput.type = "text";
      toggleBtn.innerHTML = '<i class="fas fa-eye-slash"></i>';
      eyes.classList.remove("closed");
    } else {
      passwordInput.type = "password";
      toggleBtn.innerHTML = '<i class="fas fa-eye"></i>';
      eyes.classList.add("closed");
    }
  });

  async function doLogin() {
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      msg.textContent = "All fields required";
      return;
    }

    try {
      const res = await fetch("/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!data.success) {
        msg.textContent = data.message || "Invalid email or password";
        return;
      }

      if (leftEye) leftEye.classList.add("blink");
      setTimeout(() => {
        window.location.href = data.redirect;
      }, 300);
    } catch (err) {
      console.error(err);
      msg.textContent = "Server error";
    }
  }

  loginBtn.addEventListener("click", doLogin);
  passwordInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") doLogin();
  });
  emailInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") passwordInput.focus();
  });
});
