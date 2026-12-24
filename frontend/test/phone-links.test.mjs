import assert from 'node:assert/strict'
import test from 'node:test'
import { telHref, whatsappHref } from '../src/shared/phoneLinks.js'

test('a ten-digit Indian mobile number gets the +91 country code for WhatsApp and calls', () => {
  assert.equal(whatsappHref('98765 43210'), 'https://wa.me/919876543210')
  assert.equal(whatsappHref('+91 98765-43210'), 'https://wa.me/919876543210')
  assert.equal(telHref('98765 43210'), 'tel:+919876543210')
})

test('a number with a country code is kept as entered', () => {
  assert.equal(whatsappHref('+44 20 7946 0958'), 'https://wa.me/442079460958')
  assert.equal(telHref('+44 20 7946 0958'), 'tel:+442079460958')
  assert.equal(whatsappHref('+919876543210'), 'https://wa.me/919876543210')
})

test('a ten-digit number that is not an Indian mobile number is not prefixed', () => {
  assert.equal(whatsappHref('1234567890'), 'https://wa.me/1234567890')
  assert.equal(telHref('1234567890'), 'tel:1234567890')
})

test('the WhatsApp message text is appended as an encoded query', () => {
  assert.equal(whatsappHref('98765 43210', encodeURIComponent('Hi there')), 'https://wa.me/919876543210?text=Hi%20there')
})

test('a leading trunk zero is dropped before the +91 country code is added', () => {
  assert.equal(telHref('0 98765 43210'), 'tel:+919876543210')
  assert.equal(whatsappHref('098765 43210'), 'https://wa.me/919876543210')
})

test('a bare twelve-digit number with the Indian country code gets a + for calls', () => {
  assert.equal(telHref('919876543210'), 'tel:+919876543210')
  assert.equal(whatsappHref('919876543210'), 'https://wa.me/919876543210')
})

test('input without any digits produces no link', () => {
  for (const value of ['', '  ', '()', '-', '+', 'abc', null, undefined]) {
    assert.equal(telHref(value), undefined, `tel for ${JSON.stringify(value)}`)
    assert.equal(whatsappHref(value), undefined, `wa for ${JSON.stringify(value)}`)
  }
})
