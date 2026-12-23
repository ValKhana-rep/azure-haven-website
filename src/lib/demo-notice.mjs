// The texts of content/site-data.mjs that differ per build target: the "demonstration site" notice (demoNotice, with the phone
// number from contact) and what a reservation request asks for (policies.reservation.body).
import { html } from './helpers.mjs'

/** The site data as one build target shows it: demoNotice is that target's text with the phone number filled in, and
    policies.reservation.body is that target's sentence. The pages, the data inlined for the scripts and Wren's knowledge file
    all read this copy, so no build carries the other one's text. */
export function dataForTarget(data, target) {
  const text = data.demoNotice?.[target]
  if (!text || !text.includes('{phone}')) throw new Error(`site-data: demoNotice.${target} is missing or has no {phone}`)
  const { reservation } = data.policies
  const body = reservation.body?.[target]
  if (!body) throw new Error(`site-data: policies.reservation.body.${target} is missing`)
  return {
    ...data,
    demoNotice: text.replace('{phone}', data.contact.phone),
    policies: { ...data.policies, reservation: { ...reservation, body } },
  }
}

/** The notice as a paragraph, with the phone number as a link. data comes from dataForTarget. */
export function demoNotice(data) {
  const { phone, phoneHref } = data.contact
  const [before, after] = data.demoNotice.split(phone)
  return html`<p class="demo-notice" data-demo-notice>${before}<a href="${phoneHref}">${phone}</a>${after}</p>`
}
