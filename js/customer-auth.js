(function () {
  const config = window.ModaciosSupabaseConfig;
  const status = document.getElementById("account-status");
  const accountForms = document.getElementById("account-forms");
  const signInTab = document.getElementById("signin-tab");
  const signUpTab = document.getElementById("signup-tab");
  const signInForm = document.getElementById("signin-form");
  const signUpForm = document.getElementById("signup-form");
  const signedInPanel = document.getElementById("signed-in-panel");
  const signedInEmail = document.getElementById("signed-in-email");
  const signOutButton = document.getElementById("signout-button");
  const recoveryPanel = document.getElementById("recovery-panel");
  const recoveryForm = document.getElementById("recovery-form");
  const forgotPasswordButton = document.getElementById("forgot-password");
  const accountUrl = new URL("account.html", window.location.href).href;
  let supabaseClient;
  let recoveryMode = new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";

  function showStatus(message, isError) {
    status.textContent = message;
    status.classList.toggle("is-error", Boolean(isError));
  }

  function showForm(mode) {
    recoveryMode = false;
    accountForms.hidden = false;
    signInForm.hidden = mode !== "signin";
    signUpForm.hidden = mode !== "signup";
    recoveryPanel.hidden = true;
    signedInPanel.hidden = true;
    signInTab.setAttribute("aria-pressed", String(mode === "signin"));
    signUpTab.setAttribute("aria-pressed", String(mode === "signup"));
  }

  function showSignedIn(user) {
    recoveryMode = false;
    accountForms.hidden = true;
    recoveryPanel.hidden = true;
    signedInPanel.hidden = false;
    signedInEmail.textContent = user.email || "Your Modacios account";
  }

  function showRecoveryForm() {
    recoveryMode = true;
    accountForms.hidden = true;
    signedInPanel.hidden = true;
    recoveryPanel.hidden = false;
  }

  function setBusy(form, busy) {
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = busy;
  }

  function showConfigurationError(message) {
    showStatus(message, true);
    document
      .querySelectorAll(".account-form button, .account-tab, .account-signout")
      .forEach(function (button) {
        button.disabled = true;
      });
  }

  function validatePasswordConfirmation(form) {
    const password = form.elements.password.value;
    const confirmation = form.elements.passwordConfirm.value;
    if (password !== confirmation) {
      showStatus("The passwords do not match.", true);
      form.elements.passwordConfirm.focus();
      return false;
    }
    return true;
  }

  signInTab.addEventListener("click", function () {
    showForm("signin");
    showStatus("", false);
  });

  signUpTab.addEventListener("click", function () {
    showForm("signup");
    showStatus("", false);
  });

  if (
    !config ||
    typeof config.projectUrl !== "string" ||
    typeof config.publishableKey !== "string" ||
    !config.projectUrl ||
    !config.publishableKey
  ) {
    showConfigurationError(
      "Customer accounts are not connected yet. Add the Supabase project URL and publishable key to js/supabase-config.js.",
    );
    return;
  }

  try {
    const projectUrl = new URL(config.projectUrl);
    if (projectUrl.protocol !== "https:") {
      throw new Error("The Supabase project URL must use HTTPS.");
    }
    if (projectUrl.pathname !== "/" || projectUrl.search || projectUrl.hash) {
      throw new Error(
        "Use the base Supabase Project URL only; remove any path such as /rest/v1.",
      );
    }
    if (!config.publishableKey.startsWith("sb_publishable_")) {
      throw new Error(
        "Use the Supabase Publishable key beginning with sb_publishable_. Do not use a Secret or service-role key.",
      );
    }
    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      throw new Error("The Supabase client library could not be loaded.");
    }
    supabaseClient = window.supabase.createClient(
      projectUrl.href.replace(/\/$/, ""),
      config.publishableKey,
      {
        auth: {
          flowType: "pkce",
          detectSessionInUrl: true,
          persistSession: true,
        },
      },
    );
  } catch (error) {
    console.error("Could not initialize customer accounts.", error);
    showConfigurationError(error.message);
    return;
  }

  signInForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    setBusy(signInForm, true);
    showStatus("Signing in…", false);
    try {
      const { error } = await supabaseClient.auth.signInWithPassword({
        email: signInForm.elements.email.value.trim(),
        password: signInForm.elements.password.value,
      });
      if (error) {
        throw error;
      }
      signInForm.reset();
      showStatus("You are signed in.", false);
    } catch (error) {
      console.error("Customer sign-in failed.", error);
      showStatus(error.message || "Sign-in failed. Please try again.", true);
    } finally {
      setBusy(signInForm, false);
    }
  });

  signUpForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!validatePasswordConfirmation(signUpForm)) {
      return;
    }
    setBusy(signUpForm, true);
    showStatus("Creating your account…", false);
    try {
      const { data, error } = await supabaseClient.auth.signUp({
        email: signUpForm.elements.email.value.trim(),
        password: signUpForm.elements.password.value,
        options: { emailRedirectTo: accountUrl },
      });
      if (error) {
        throw error;
      }
      signUpForm.reset();
      if (data.session) {
        showStatus("Your account is ready. You are signed in.", false);
      } else {
        showStatus(
          "If this address can be registered, check your inbox for a confirmation link.",
          false,
        );
        showForm("signin");
      }
    } catch (error) {
      console.error("Customer sign-up failed.", error);
      showStatus(error.message || "Account creation failed. Please try again.", true);
    } finally {
      setBusy(signUpForm, false);
    }
  });

  forgotPasswordButton.addEventListener("click", async function () {
    const emailInput = signInForm.elements.email;
    if (!emailInput.reportValidity()) {
      return;
    }
    forgotPasswordButton.disabled = true;
    showStatus("Sending password reset instructions…", false);
    try {
      const { error } = await supabaseClient.auth.resetPasswordForEmail(
        emailInput.value.trim(),
        { redirectTo: accountUrl },
      );
      if (error) {
        throw error;
      }
      showStatus(
        "If an account exists for this address, password reset instructions will arrive by email.",
        false,
      );
    } catch (error) {
      console.error("Password reset request failed.", error);
      showStatus(error.message || "Could not request a password reset.", true);
    } finally {
      forgotPasswordButton.disabled = false;
    }
  });

  recoveryForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!validatePasswordConfirmation(recoveryForm)) {
      return;
    }
    setBusy(recoveryForm, true);
    showStatus("Updating your password…", false);
    try {
      const { data, error } = await supabaseClient.auth.updateUser({
        password: recoveryForm.elements.password.value,
      });
      if (error) {
        throw error;
      }
      recoveryForm.reset();
      recoveryMode = false;
      if (data.user) {
        showSignedIn(data.user);
      }
      showStatus("Your password has been updated.", false);
    } catch (error) {
      console.error("Password update failed.", error);
      showStatus(error.message || "Could not update your password.", true);
    } finally {
      setBusy(recoveryForm, false);
    }
  });

  signOutButton.addEventListener("click", async function () {
    signOutButton.disabled = true;
    try {
      const { error } = await supabaseClient.auth.signOut();
      if (error) {
        throw error;
      }
      showForm("signin");
      showStatus("You have signed out.", false);
    } catch (error) {
      console.error("Customer sign-out failed.", error);
      showStatus(error.message || "Could not sign out.", true);
    } finally {
      signOutButton.disabled = false;
    }
  });

  supabaseClient.auth.onAuthStateChange(function (event, session) {
    if (event === "PASSWORD_RECOVERY") {
      showRecoveryForm();
      showStatus("Choose a new password for your account.", false);
    } else if (!recoveryMode && session && session.user) {
      showSignedIn(session.user);
    } else if (!recoveryMode && !session) {
      showForm("signin");
    }
  });

  supabaseClient.auth
    .getSession()
    .then(function ({ data, error }) {
      if (error) {
        throw error;
      }
      if (recoveryMode) {
        showRecoveryForm();
        showStatus("Choose a new password for your account.", false);
      } else if (data.session && data.session.user) {
        showSignedIn(data.session.user);
      } else {
        showForm("signin");
        showStatus("", false);
      }
    })
    .catch(function (error) {
      console.error("Could not load the customer session.", error);
      showStatus("Could not check your account session. Reload and try again.", true);
    });
})();
