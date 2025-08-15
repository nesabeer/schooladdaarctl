// IMPORTANT: Replace with your Firebase project's configuration.
// You can find this in the Firebase console under Project settings > General.

const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_AUTH_DOMAIN",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_STORAGE_BUCKET",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// Also, you will need to generate a private key for the Admin SDK.
// Go to Project settings > Service accounts and click "Generate new private key".
// This will download a JSON file. You'll need to set the path to this file
// as an environment variable (e.g., GOOGLE_APPLICATION_CREDENTIALS) or
// load it directly in your backend code. For this project, we will expect
// it to be named 'serviceAccountKey.json' in the root directory.

module.exports = firebaseConfig;
