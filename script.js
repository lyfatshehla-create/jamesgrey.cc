// James Grey Investments website

const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = new Date().getFullYear();

// "Request Terminal early access" pre-ticks the Terminal interest
document.querySelectorAll('[data-interest]').forEach((link) => {
  link.addEventListener('click', () => {
    const box = document.querySelector(`input[name="interest"][value="${link.dataset.interest}"]`);
    if (box) box.checked = true;
  });
});

// Waitlist form
// TODO: connect to a real backend or email service before going live.
// Right now submissions are validated but not sent or stored anywhere —
// the success message below says exactly that, so the page never claims
// to have recorded details it has not.
const form = document.getElementById('waitlistForm');
if (form) {
  const msg = document.getElementById('formMsg');
  const MAX_NAME = 80;
  const MAX_EMAIL = 254;

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    msg.classList.remove('error');

    const name = form.elements.name.value.trim().slice(0, MAX_NAME);
    const email = form.elements.email.value.trim().slice(0, MAX_EMAIL);
    const interests = [...form.querySelectorAll('input[name="interest"]:checked')].map((i) => i.value);

    if (!name || name.length > MAX_NAME) {
      msg.textContent = 'Please enter your name (up to 80 characters).';
      msg.classList.add('error');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > MAX_EMAIL) {
      msg.textContent = 'Please enter a valid email address.';
      msg.classList.add('error');
      return;
    }
    if (interests.length === 0) {
      msg.textContent = 'Please choose at least one service.';
      msg.classList.add('error');
      return;
    }
    if (!form.elements.consent.checked) {
      msg.textContent = 'Please tick the consent box so we can email you.';
      msg.classList.add('error');
      return;
    }

    msg.textContent = `Thanks, ${name.split(' ')[0]} — waitlist signup isn't connected to a backend yet, so your details were NOT recorded. To make sure you're on the list, email your name, email address and chosen services to [TODO: insert contact email].`;
    form.reset();
  });
}
