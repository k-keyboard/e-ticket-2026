import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getCheckoutCustomerName } from '../server/utils/stripeCustomer.ts'

test('Checkout prefers the collected individual name over billing name', () => {
    assert.equal(getCheckoutCustomerName({
        customer_details: { individual_name: '  Test Attendee  ', name: 'Billing Name' },
        collected_information: { individual_name: 'Other Name' },
    }), 'Test Attendee')
    assert.equal(getCheckoutCustomerName({
        customer_details: { individual_name: 'Test Attendee', name: null },
    }), 'Test Attendee')
})

test('Checkout supports collected information and legacy billing name fallbacks', () => {
    assert.equal(getCheckoutCustomerName({
        customer_details: { individual_name: ' ', name: 'Billing Name' },
        collected_information: { individual_name: '  Test Attendee  ' },
    }), 'Test Attendee')
    assert.equal(getCheckoutCustomerName({
        customer_details: { individual_name: null, name: '  Billing Name  ' },
    }), 'Billing Name')
})

test('Checkout uses a consistent guest name when no usable name is available', () => {
    for (const session of [{}, { customer_details: null }, {
        customer_details: { individual_name: '', name: ' ' },
        collected_information: { individual_name: null },
    }]) {
        assert.equal(getCheckoutCustomerName(session), 'Guest')
    }
})