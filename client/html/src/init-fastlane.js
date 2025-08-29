async function initFastlane() {
  try {
    if (!window.paypal.Fastlane) {
      throw new Error('PayPal script loaded but no Fastlane module');
    }

    const { identity, profile, FastlanePaymentComponent, FastlaneWatermarkComponent } =
      await window.paypal.Fastlane({
        styles: {
          root: {
            backgroundColor: '#faf8f5',
          },
        },
      });

    const paymentComponent = await FastlanePaymentComponent();

    (await FastlaneWatermarkComponent({ includeAdditionalInfo: true }))
      .render('#watermark-container');

    let memberAuthenticatedSuccessfully;
    let email;
    let shippingAddress;
    let paymentToken;

    const form = document.querySelector('form');
    const customerSection = document.getElementById('customer');
    const emailSubmitButton = document.getElementById('email-submit-button');
    const shippingSection = document.getElementById('shipping');
    const paymentSection = document.getElementById('payment');
    const checkoutButton = document.getElementById('checkout-button');
    let activeSection = customerSection;

    const setActiveSection = (section) => {
      activeSection.classList.remove('active');
      section.classList.add('active', 'visited');
      activeSection = section;
    };

    const getAddressSummary = ({
      companyName,
      address: { addressLine1, addressLine2, adminArea2, adminArea1, postalCode, countryCode } = {},
      name: { firstName, lastName, fullName } = {},
      phoneNumber: { countryCode: telCountryCode, nationalNumber } = {},
    }) => {
      const isNotEmpty = (f) => !!f;
      return [
        fullName || [firstName, lastName].filter(isNotEmpty).join(' '),
        companyName,
        [addressLine1, addressLine2].filter(isNotEmpty).join(', '),
        [adminArea2, [adminArea1, postalCode].filter(isNotEmpty).join(' '), countryCode]
          .filter(isNotEmpty).join(', '),
        [telCountryCode, nationalNumber].filter(isNotEmpty).join('')
      ].filter(isNotEmpty).join('\n');
    };

    const setShippingSummary = (address) => {
      shippingSection.querySelector('.summary').innerText = getAddressSummary(address);
    };

    const validateFields = (form, fields = []) => {
      if (!fields.length) return true;
      let valid = true, invalid = [];
      fields.forEach(f => {
        const el = form.elements[f];
        if (!el.checkValidity()) { valid = false; invalid.push(f); el.classList.add('input-invalid'); }
        else el.classList.remove('input-invalid');
      });
      if (invalid.length) form.elements[invalid[0]].reportValidity();
      return valid;
    };

    emailSubmitButton.addEventListener('click', async () => {
      if (!validateFields(form, ['email'])) return;

      emailSubmitButton.setAttribute('disabled', '');
      email = form.elements['email'].value;
      form.reset();
      document.getElementById('email-input').value = email;

      shippingSection.classList.remove('visited');
      setShippingSummary({});
      paymentSection.classList.remove('visited', 'pinned');
      memberAuthenticatedSuccessfully = undefined;
      shippingAddress = undefined;
      paymentToken = undefined;

      paymentComponent.render('#payment-component');

      try {
        const { customerContextId } = await identity.lookupCustomerByEmail(email);

        if (customerContextId) {
          const authResponse = await identity.triggerAuthenticationFlow(customerContextId);
          console.log('Auth response:', authResponse);

          if (authResponse?.authenticationState === 'succeeded') {
            memberAuthenticatedSuccessfully = true;

            console.log('Fastlane Profile Data:', authResponse.profileData);

            // ✅ Prefer real address if available, else fallback
            shippingAddress = authResponse.profileData?.shippingAddress || {
              name: { fullName: 'Sandbox User' },
              address: {
                addressLine1: '123 Test St',
                adminArea2: 'San Jose',
                adminArea1: 'CA',
                postalCode: '95131',
                countryCode: 'US',
              },
              phoneNumber: { countryCode: '+1', nationalNumber: '4086237025' },
            };

            if (!authResponse.profileData?.shippingAddress) {
              console.warn('⚠️ Sandbox returned no shipping address, using fallback.');
            } else {
              console.log('✅ Using real Fastlane shipping data.');
            }

            paymentToken = authResponse.profileData?.card || { last4: '4769' };
          } else {
            console.warn('⚠️ Fastlane authentication failed.');
          }
        } else {
          console.log('No customerContextId (user not recognized by Fastlane).');
        }

        customerSection.querySelector('.summary').innerText = email;
        if (shippingAddress) setShippingSummary(shippingAddress);
        if (memberAuthenticatedSuccessfully) {
          shippingSection.classList.add('visited');
          paymentSection.classList.add('pinned');
          setActiveSection(paymentSection);
        } else {
          setActiveSection(shippingSection);
        }
      } finally {
        emailSubmitButton.removeAttribute('disabled');
      }
    });

    emailSubmitButton.removeAttribute('disabled');
    document.getElementById('email-edit-button').addEventListener('click', () => setActiveSection(customerSection));

    document.getElementById('shipping-submit-button').addEventListener('click', () => {
      const required = form.elements['shipping-required'].checked;
      if (!required) { shippingAddress = undefined; setActiveSection(paymentSection); setShippingSummary({}); return; }
      if (!validateFields(form, ['given-name','family-name','address-line1','address-level2','address-level1','postal-code','country','tel-country-code','tel-national'])) return;

      const f = form.elements;
      shippingAddress = {
        companyName: f['company'].value,
        address: {
          addressLine1: f['address-line1'].value,
          addressLine2: f['address-line2'].value,
          adminArea2: f['address-level2'].value,
          adminArea1: f['address-level1'].value,
          postalCode: f['postal-code'].value,
          countryCode: f['country'].value,
        },
        name: { firstName: f['given-name'].value, lastName: f['family-name'].value, fullName: `${f['given-name'].value} ${f['family-name'].value}` },
        phoneNumber: { countryCode: f['tel-country-code'].value, nationalNumber: f['tel-national'].value },
      };
      setShippingSummary(shippingAddress);
      paymentComponent.setShippingAddress(shippingAddress);
      setActiveSection(paymentSection);
    });

    document.getElementById('shipping-edit-button').addEventListener('click', async () => {
      if (memberAuthenticatedSuccessfully) {
        const { selectionChanged, selectedAddress } = await profile.showShippingAddressSelector();
        if (selectionChanged) {
          console.log('New address selected:', selectedAddress);
          shippingAddress = selectedAddress;
          setShippingSummary(shippingAddress);
          paymentComponent.setShippingAddress(shippingAddress);
        }
      } else setActiveSection(shippingSection);
    });

    document.getElementById('payment-edit-button').addEventListener('click', () => setActiveSection(paymentSection));

    checkoutButton.addEventListener('click', async () => {
      checkoutButton.setAttribute('disabled', '');
      try {
        paymentToken = await paymentComponent.getPaymentToken();
        console.log('Payment token:', paymentToken);
        const headers = new Headers(); headers.append('Content-Type', 'application/json');
        const body = JSON.stringify({ ...(form.elements['shipping-required'].checked && { shippingAddress }), paymentToken });
        const resp = await fetch('transaction', { method: 'POST', headers, body });
        const { result, error } = await resp.json();
        if (error) console.error(error);
        else if (result?.id) alert(`Order ${result.id}: ${result.status}`);
      } finally {
        checkoutButton.removeAttribute('disabled');
      }
    });
  } catch (error) {
    console.error('Fastlane Init Error:', error);
  }
}

initFastlane();