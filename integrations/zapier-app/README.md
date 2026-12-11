# Course360 app for Zapier

One app serves every school: each school connects **its own** Zapier account by
pasting one of its own Course360 API keys (Course360 → Integrations → API Keys).
The key decides which school the Zap reads from and writes to.

Triggers (instant, REST hooks): New Enrollment, Course Completed, Lesson Completed,
New Order, Form Submitted, New Member. Action: Enroll Student. Search: Find Student.

## Publish (once, by the Course360 owner)

```bash
cd integrations/zapier-app
npm install
npx zapier login
npx zapier register "Course360"
npx zapier push
```

Then invite schools from the Zapier developer dashboard, or submit the app for
public listing. Set `COURSE360_API_URL` in the Zapier app's environment only if the
API lives somewhere other than `https://course360.app/api/v1`.

Schools that don't use the app can still use **Webhooks by Zapier → Catch Hook**
from Course360 → Integrations → Webhooks.
