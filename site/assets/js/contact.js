(function () {
  'use strict'
  var form = document.getElementById('contact-form')
  if (!form) return
  var status = document.getElementById('cf-status')
  var topic = form.elements.subject
  // The front desk phone from the site data, for the 'example inbox' notes
  var PHONE = (function () { try { var d = JSON.parse(document.getElementById('ah-data').textContent); return (d.contact && d.contact.phone) || '' } catch (e) { return '' } })()
  var MAX = 1800 // keeps the whole mailto link inside what mail apps accept

  function fieldError(id, msg) {
    var p = document.getElementById('cf-' + id + '-error')
    var input = document.getElementById('cf-' + id)
    p.textContent = msg || ''
    p.hidden = !msg
    if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid')
  }

  function check() {
    var name = form.elements.name.value.trim()
    var email = form.elements.email.value.trim()
    var message = form.elements.body.value.trim()
    var errors = {}
    if (!name) errors.name = 'Add your name so we know who to reply to.'
    if (!email) errors.email = 'Add your email so we have somewhere to reply.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'That email looks incomplete. Check for the @ and the domain.'
    if (!message) errors.body = 'Write a line or two about what you need.'
    return { values: { name: name, email: email, message: message }, errors: errors }
  }

  form.setAttribute('novalidate', '')
  form.addEventListener('submit', function (e) {
    e.preventDefault()
    var r = check()
    fieldError('name', r.errors.name)
    fieldError('email', r.errors.email)
    fieldError('message', r.errors.body)
    var first = Object.keys(r.errors)[0]
    if (first) {
      status.textContent = ''
      document.getElementById('cf-' + (first === 'body' ? 'message' : first)).focus()
      return
    }
    var opt = topic.options[topic.selectedIndex]
    var to = opt.getAttribute('data-to') || form.getAttribute('data-default-to')
    var body = r.values.message + '\n\n' + r.values.name + '\n' + r.values.email
    var url = 'mailto:' + to + '?subject=' + encodeURIComponent(topic.value) + '&body=' + encodeURIComponent(body)
    if (url.length > MAX) {
      status.textContent = 'That message is too long to hand to your email app. Shorten it' + (PHONE ? ', or phone the front desk on ' + PHONE : '') + '. The address ' + to + ' is an example in this demo.'
      return
    }
    status.textContent = 'Your email app should open with the message addressed to ' + to + ', an example address in this demo, so nothing reaches the Haven from here.' + (PHONE ? ' For real enquiries, phone the front desk on ' + PHONE + '.' : '')
    window.location.href = url
  })

  ;['name', 'email', 'message'].forEach(function (id) {
    document.getElementById('cf-' + id).addEventListener('input', function () { fieldError(id, '') })
  })
})()
