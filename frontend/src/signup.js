const signupBtn = document.getElementById("signupBtn");
const msg = document.getElementById("signupMsg");
const passwordInput = document.getElementById("password");
const confirmInput = document.getElementById("confirmPassword");
const togglePassword = document.getElementById("togglePassword");
const toggleConfirmPassword = document.getElementById("toggleConfirmPassword");
const eyes = document.getElementById("bearEyes");

function bindToggle(button, input) {
  if (!button || !input) return;
  button.addEventListener("click", () => {
    const isHidden = input.type === "password";
    input.type = isHidden ? "text" : "password";
    button.innerHTML = isHidden
      ? '<i class="fas fa-eye-slash"></i>'
      : '<i class="fas fa-eye"></i>';
    if (eyes) {
      eyes.classList.toggle("closed", !isHidden);
    }
  });
}

bindToggle(togglePassword, passwordInput);
bindToggle(toggleConfirmPassword, confirmInput);

if (passwordInput && eyes) {
  passwordInput.addEventListener("focus", () => eyes.classList.add("closed"));
  passwordInput.addEventListener("blur", () => {
    if (passwordInput.type === "text") eyes.classList.remove("closed");
  });
}

async function handleSignup() {
  const name = document.getElementById("fullName").value.trim();
  const email = document.getElementById("email").value.trim();
  const phone = document.getElementById("phone").value.trim();
  const password = passwordInput.value;
  const confirm = confirmInput.value;

  if (!name || !email || !phone || !password || !confirm) {
    msg.innerText = "All fields are required";
    return;
  }

  if (password.length < 6) {
    msg.innerText = "Password must be at least 6 characters";
    return;
  }

  if (password !== confirm) {
    msg.innerText = "Passwords do not match";
    return;
  }

  try {
    const res = await fetch("/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, phone, password }),
    });

    const data = await res.json();

    if (data.success) {
      msg.innerText = "Signup successful! Redirecting to login...";
      setTimeout(() => {
        window.location.href = "/login.html";
      }, 1000);
    } else {
      msg.innerText = data.message || "Signup failed";
    }
  } catch (err) {
    msg.innerText = "Server error";
  }
}

signupBtn.addEventListener("click", handleSignup);
if (confirmInput) {
  confirmInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") handleSignup();
  });
}
