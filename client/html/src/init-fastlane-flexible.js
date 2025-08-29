async function initFastlane() {
  try {
    if (!window.paypal.Fastlane) {
      throw new Error('PayPal script loaded but no Fastlane module');
    }

    const {
      identity,
      profile,
      FastlaneCardComponent,
      FastlaneWatermarkComponent,
    } = await window.paypal.Fastlane({
      styles: {
        root: { backgroundColor: '#faf8f5' },
      },
    });

    const cardComponent = await FastlaneCardComponent();
    const paymentWatermark = await FastlaneWatermarkComponent({
      includeAdditionalInfo: false,
    });

    (await FastlaneWatermarkComponent({ includeAdditionalInfo: true }))
      .render('#watermark-container');

    // State
    let memberAuthenticatedSuccessfully;
    let memberHasSavedPaymentMethods;
    let email;
    let shippingAddress;
    let billingAddress;
    let paymentToken;

    // Form & sections
    const form = document.querySelector('form');
    const customerSection = document.getElementById('customer');
    const emailSubmitButton = document.getElementById('email-submit-button');
    const shippingSection = document.getElementById('shipping');
    const billingSection = document.getElementById('billing');
    const paymentSection = document.getElementById('payment');
    const paymentEditButton = document.getElementById('payment-edit-button');
    const checkoutButton = document.getElementById('checkout-button');
    let activeSection = customerSection;

    const setActiveSection = (section) => {
      activeSection.classList.remove('active');
      section.classList.add('active', 'visited');
      activeSection = section;
    };

    const setShippingSummary = (address) => {
      shippingSection.querySelector('.summary').innerText = JSON.stringify(address, null, 2);
    };

    const setBillingSummary = (address) => {
      billingSection.querySelector('.summary').innerText = JSON.stringify(address, null, 2);
    };

    const setPaymentSummary = (paymentToken) => {
      document.getElementById('selected-card').innerText = paymentToken
        ? `💳 •••• ${paymentToken.paymentSource.card.lastDigits}`
        : '';
    };

    // Submit email
    emailSubmitButton.addEventListener('click', async () => {
      emailSubmitButton.setAttribute('disabled', '');
      email = form.elements['email'].value;

      try {
        const { customerContextId } = await identity.lookupCustomerByEmail(email);

        if (customerContextId) {
          const authResponse = await identity.triggerAuthenticationFlow(customerContextId);

          if (authResponse?.authenticationState === 'succeeded') {
            memberAuthenticatedSuccessfully = true;
            shippingAddress = authResponse.profileData?.shippingAddress;
            paymentToken = authResponse.profileData?.card;
            billingAddress = paymentToken?.paymentSource.card.billingAddress;
          }
        }

        // 🚨 Fallback if sandbox doesn’t return profile data
        if (!shippingAddress) {
          shippingAddress = {
            name: { firstName: "John", lastName: "Doe" },
            address: {
              addressLine1: "123 Test St",
              adminArea2: "San Jose",
              adminArea1: "CA",
              postalCode: "95131",
              countryCode: "US"
            },
            phoneNumber: { countryCode: "1", nationalNumber: "4086237025" }
          };
        }
        if (!billingAddress) {
          billingAddress = {
            addressLine1: "123 Test St",
            adminArea2: "San Jose",
            adminArea1: "CA",
            postalCode: "95131",
            countryCode: "US"
          };
        }
        if (!paymentToken) {
          paymentToken = {
            paymentSource: { card: { lastDigits: "4769" } }
          };
        }

        // Autofill shipping inputs
        document.getElementById('given-name').value = shippingAddress.name.firstName;
        document.getElementById('family-name').value = shippingAddress.name.lastName;
        document.getElementById('shipping-address-line1').value = shippingAddress.address.addressLine1;
        document.getElementById('shipping-address-level2').value = shippingAddress.address.adminArea2;
        document.getElementById('address-level1').value = shippingAddress.address.adminArea1;
        document.getElementById('shipping-postal-code').value = shippingAddress.address.postalCode;
        document.getElementById('shipping-country').value = shippingAddress.address.countryCode;
        document.getElementById('tel-country-code').value = shippingAddress.phoneNumber.countryCode;
        document.getElementById('tel-national').value = shippingAddress.phoneNumber.nationalNumber;

        // Autofill billing inputs
        document.getElementById('address-line1').value = billingAddress.addressLine1;
        document.getElementById('billing-address-level2').value = billingAddress.adminArea2;
        document.getElementById('billing-address-level1').value = billingAddress.adminArea1;
        document.getElementById('billing-postal-code').value = billingAddress.postalCode;
        document.getElementById('billing-country').value = billingAddress.countryCode;

        // Summaries
        setShippingSummary(shippingAddress);
        setBillingSummary(billingAddress);
        setPaymentSummary(paymentToken);
        paymentWatermark.render('#payment-watermark');

        // Sections
        shippingSection.classList.add('visited');
        setActiveSection(paymentSection);

      } finally {
        emailSubmitButton.removeAttribute('disabled');
      }
    });

    emailSubmitButton.removeAttribute('disabled');

  } catch (error) {
    console.error(error);
  }
}

initFastlane();