# Setting up the email script

Use a browser on a computer if you can; the script editor is awkward on a phone.
Use your personal Google account. A university account may block the "Anyone" setting in step 6.

1. Go to https://script.google.com and choose **New project**. Name it `OAM email`.
2. Delete the few lines in the editor. Paste in everything from [Code.gs](Code.gs) and save (Ctrl+S).
3. Choose **Project Settings** (the gear on the left). Under **Script Properties** choose **Add script property** and add two:
   - `OAM_TO`: the address that should receive the files
   - `OAM_PASSPHRASE`: words of your own, at least 12 characters. Do not reuse a password.

   Choose **Save script properties**.
4. Go back to the **Editor**. In the bar above the code, pick `checkSetup` in the list of functions and choose **Run**.
5. Google asks for permission to send email as you. It may warn that it hasn't verified the app, because you wrote it yourself: choose **Advanced**, then **Go to OAM email**, then allow it. The log below the code should say `READY`.
6. Choose **Deploy > New deployment**. Click the gear beside **Select type** and choose **Web app**. Set **Execute as** to **Me** and **Who has access** to **Anyone**. Choose **Deploy**.
7. Copy the **Web app** address. It ends in `/exec`. Keep the address and the passphrase private, and never put either in this repository.
8. On the phone, open **Settings** in Open Alex Monitor. Under **Email**, enter the script address and the passphrase, then tap **Save and check the email link**. It should say that the email link works.

"Anyone" lets the phone reach the script without signing in to Google. The script still refuses any request without your passphrase, and it can only email the one address in `OAM_TO`.

## Changing the script later

Paste in the new code and save. Then choose **Deploy > Manage deployments**, the pencil, **Version: New version**, **Deploy**. This keeps the same address. A new deployment would have a different one.
Changing a script property needs no new deployment.
