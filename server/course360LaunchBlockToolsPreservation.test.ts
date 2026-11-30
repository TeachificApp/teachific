import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import {
  COURSE360_BLOCK_TOOLS_INVERSES as inverses,
  COURSE360_BLOCK_TOOLS_NEW_PINS as pins,
  COURSE360_BLOCK_TOOLS_HISTORICAL_STATES as historical,
  restoreCourse360BlockToolsSource as restore,
} from "./course360LaunchBlockToolsPreservation";
import { restoreCourse360Forms360Source } from "./course360LaunchForms360Preservation";
import { restoreCourse360WebinarSource } from "./course360LaunchWebinarPreservation";
import { restoreCourse360LaunchReviewFixSource } from "./course360LaunchContinuationReviewFixPreservation";
import { restoreCourse360LaunchContinuationSource } from "./course360LaunchContinuationPreservation";
import { restoreCourse360LaunchRepairIntegrationSource } from "./course360LaunchRepairIntegrationPreservation";
import { restoreCourse360LaunchRepairSource } from "./course360LaunchRepairPreservation";
import { restoreCourse360LaunchCorrectiveCommerceSource } from "./course360LaunchCorrectiveCommercePreservation";
import { restoreCourse360LaunchOnboardingSource } from "./course360LaunchOnboardingPreservation";
import { restoreCourse360LaunchOwnerSource } from "./course360LaunchOwnerPreservation";
import { restoreCourse360LaunchPaidToolsSource } from "./course360LaunchPaidToolsPreservation";
import { restoreCourse360LaunchLmsSource } from "./course360LaunchLmsPreservation";
import { restoreCourse360LaunchReadinessSource } from "./course360LaunchReadinessPreservation";
import { restoreCourse360LaunchSchoolCommerceSource } from "./course360LaunchSchoolCommercePreservation";
import { restoreCourse360MobileSyncSource } from "./course360MobileSyncPreservation";
import { restoreCourse360MobileEditorSource } from "./course360MobileEditorPreservation";

/** Original inventory and provenance are literals independently checked from
 * untouched f85/ddc archives by the external preparer. No /home archive reads,
 * snapshot rewrites, expected-hash regeneration, or leaf/test self-pins. */
const evidence = {
  "baselineRevision": "f85e2d1f55bf08c91ced5f349178f2468e9fe761",
  "inventory": {
    ".env.production": "2b96f6ce20dd4b0f511cb5aa533968ebc4950a43dea5ed0763bed633555d328b",
    ".env.railway.example": "7264e3feb0661057d01f23d6fd883d9cb324852f441395a7ae86327cb9983d80",
    ".gitignore": "d97e588b75d8bc00f29de16c500d585fa2c0fc761b92cd3701d7a14aff6e799e",
    ".gitkeep": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    ".manus-logs/package-auth-preview-check.txt": "6a7eabe6535fa47685b0587b3b5bc59282fa9e8a21c940c43b3ab0dc7b52e8d1",
    ".manus/db/db-query-1774858606248.json": "f037e6c5259e97011b30b66fe2054afd6133acbac67f0f1f30a408f12e7bc3c2",
    ".manus/db/db-query-1774858616279.json": "baa9875e551a35f8eb77984ad5dbcc6b71e36362b9b7c16445ee18470c2e74bc",
    ".manus/db/db-query-1774858673529.json": "55f3c438ac6c845746d3556f81042d88cf7e5f8f3c34d2442898140e10e87580",
    ".manus/db/db-query-1774858929428.json": "d6ffea37af6dbd28671a667d1ab2d92fc25fbcfe706b2b2d062ed16582461581",
    ".manus/db/db-query-1774858938563.json": "bb752bf750b67ce83a337fab14c0680b6ac4714b1695ce87b713c78e19407f53",
    ".manus/db/db-query-1774862463093.json": "41d56a233f8f75a5bcf50d1d85f3ea9f1f2bcfcd3f70f051371b4c7e7d03aa72",
    ".manus/db/db-query-1774862467673.json": "3cbbfabb4a261ed0c44101b82b97ece9c2f9bde7c732c37dd0761cf770b1736c",
    ".manus/db/db-query-1774862473667.json": "881ea3c571ddc0e439bfec7af4800d65ee97a9ddd18bd6ce142264d3d9021e65",
    ".manus/db/db-query-1774864730832.json": "9bdcc9beed2e79a27cc9de21b5f181aae7bd67e94070e2576481e9a73e69094f",
    ".manus/db/db-query-1774864738550.json": "d9af090afa77fdfcecade2dc313f69ba816af1b5e2cb93484d79b7050f981ccc",
    ".manus/db/db-query-1774873931017.json": "6864377382a16715491e7b3d8335e11cd2c9765a1bc74c5a2adf8f965b95ed13",
    ".manus/db/db-query-1774874103001.json": "3971cfab491fc7ae5555559f28d00f813a7e14c96fab52daf37596bdec3d7d5c",
    ".manus/db/db-query-1774874121716.json": "e912a1bb744dd0dbe1ff00d00b2444c52255f791f2e0badefcd1aecf6f98329d",
    ".manus/db/db-query-1774874163789.json": "2b4013e2edea528966949354fd88635eb6cc0a5b00f83aabeb64c7347d5f7629",
    ".manus/db/db-query-1774874182794.json": "e321fee1bc25fe9df1535d2f52fd0611c60c8d9083ba5adefc27def08c6165d6",
    ".manus/db/db-query-1774874873762.json": "0ae198e3bd3ea583040152f5ff19b27d41feebae854f7b2b0acb5a96e0fbce00",
    ".manus/db/db-query-1774874881547.json": "f6575031c1f44bc1691c50e905b143cb04614b5c70b926153286a9cf0f8628aa",
    ".manus/db/db-query-1774874891401.json": "3581b37b10d40187fb48ac5ed8baa233bade7e88f940ec855a1988a57c90faf1",
    ".manus/db/db-query-1774874897613.json": "552432b80b1abbd9aa7a41dff94900b4db9bd4149eface07dbe57aff1c9d7b51",
    ".manus/db/db-query-1774874902117.json": "282151593932ed6b45236feb75f7241a6fc0eedad146382b01b0a0577b67e70a",
    ".manus/db/db-query-1774874905301.json": "334b5dcdf282da7bb0a940940e7f2ff999f77574a426d1450ada509345036893",
    ".manus/db/db-query-1774875128527.json": "64845e4b5128c3f5a9a24526e484ad62f9a87bc4a54ee021a0972e68d8fb3bc5",
    ".manus/db/db-query-1774875133129.json": "8827c8fc9d6f9fcaa8ccc5f5608af3a3a71c60bd86257fe347237e512a21c6f5",
    ".manus/db/db-query-1774882342068.json": "2e874653f28018945c3edf8ab4624d228ed2f5a118b49a18b58589ffc7e43a99",
    ".manus/db/db-query-1774882507526.json": "cbf11e0a4fc81518f1ee923ce66dcc631d69c08f7facd21b08b6d96364bef856",
    ".manus/db/db-query-1774882850824.json": "b900529d7bf9b78b47c3636893539c4ddf2be6b068bed8aedc9699d59f750955",
    ".manus/db/db-query-1774884982011.json": "341514a070557747fcf1e9eb64119eea44839dccf8ee0f71d7143f7c05b8b27f",
    ".manus/db/db-query-1774885229597.json": "3989abe3b7ccc52e73c4fab60982beaf6f0453277b3249b91959cfc5e18f4097",
    ".manus/db/db-query-1774886116384.json": "57bbd7aba71e76f8066618cff51425db110f7f67c5227e6db8584863e7d694ad",
    ".manus/db/db-query-1774886137748.json": "bfa84426c03cd960ac1b6ac36c55fedec629d800cd12686d10f8b8136a6e64b8",
    ".manus/db/db-query-1774886144378.json": "35a229fb9ae9fbb6527d65b57274be001f8e2a365742607b0177d7ed29ee9093",
    ".manus/db/db-query-1774886166628.json": "33dee04269e8d89977a7807c33c169efb517301f97e4e2d025ebe336acbfabe8",
    ".manus/db/db-query-1774890702917.json": "c4956a52b21c26d983827c63d69ba9aa1296c0b8c309f5ecd3a31a4d62a75f22",
    ".manus/db/db-query-1774893080189.json": "5115596ccc0efe61fa556cd878536b213611351928bf865a054aa7aa939dce97",
    ".manus/db/db-query-1774902361853.json": "9a9750ec9ccd9cacb7d64ea6e47050007db41c7b7fcd7ff5641111e6869eb830",
    ".manus/db/db-query-1774902458164.json": "6d0bedc19afbf27975152ea0ceced668b456bebcf926fa83139cf7535d767aa7",
    ".manus/db/db-query-1774902465181.json": "7e19b1a0f79bb97a14c2fdea1cb9374997219f9ac7d1d82c75d934792ef978c0",
    ".manus/db/db-query-1774902543764.json": "abe10bd3640507ca970f6a9378b8dcaa04776fd535c41ec0e281265e97ff57da",
    ".manus/db/db-query-1775654476821.json": "f3f22da8c246b05c89a216779737265d3bc8c0a19179ed0fdda3dab92f36d3b6",
    ".manus/db/db-query-1780194579430.json": "8675e108f32496c82b7e6f7949a66c85d7d27cccf9d812e65ab1bc3184523423",
    ".manus/db/db-query-1780195646736.json": "c59bbbe84219d95ea90c89a2041d4097151f49d230b36d10befd7ff20e374e90",
    ".manus/db/db-query-1780195792216.json": "97c9f014e8b04f7e28910a17d40761f147dc13315b119eb542e460d48cc0fe03",
    ".manus/db/db-query-1780204252453.json": "7ff1c8f8e7ba057dc0c30d78536166001bcd9d045a7271df4a27c5facbf312d5",
    ".manus/db/db-query-1780205738868.json": "445d6c528e2245d5e02b9ec73ef842c5de527997f2f4fb57a341223f654c1da5",
    ".manus/db/db-query-1780205861090.json": "bc3ea16449f9aef7a24006f34ea39a3450898581dc441fc8f3808cea0693f819",
    ".manus/db/db-query-1780206089890.json": "d7f209ee4ab6a321d027c27e56861544a0ddcd906f9554f56b9ad267db69edc3",
    ".manus/db/db-query-1780206181065.json": "fb1afeee27ad72164312913dcb3a101417a1c4dc349c693607dc0b94d4f5b50b",
    ".manus/db/db-query-1780206381698.json": "df5b99cbdb045f5148dd0c8f3e9418f48003eb018acb208d21133ac41402fb11",
    ".manus/db/db-query-1780206662788.json": "66326337c87edb8be2e33d324daef7eda80321e853955cd3024a643bcb230666",
    ".manus/db/db-query-1780206768601.json": "7c85cb978d818874f04b207e4dd0d9d910f2434ec6c068eedb358115cb1edd86",
    ".manus/db/db-query-1780207080402.json": "9900df1719e5b5b05b9882cafc83073793ca3b145da2d14281380a2a87e475d8",
    ".manus/db/db-query-1780230251870.json": "9c6563a73e06ba2cf8895ef5054bdbd57a86c0a8007360adaad2ca4709472f50",
    ".manus/db/db-query-1780232604460.json": "6d1ef65db97296ddc24b054117673abf84e9bc284cf2f59c0bf6b9e97866144c",
    ".manus/db/db-query-1780332018506.json": "0410fec22fb0698b14c5264403bc843d489637f1ca2f9df35536a5a886fc6acc",
    ".manus/db/db-query-1780332050734.json": "2716ebc3b5c56a14dc44003e2960089222806e9f6ebdbdd1a10fae759fae7986",
    ".manus/db/db-query-1780332066711.json": "9282f3a475acab258c6d811a96d0b304affb5cb034ac51aeb2e625f2eb887502",
    ".manus/db/db-query-1780332080446.json": "61fd147759bfe6e5ea2f86d709fafe1dfec30229034db1c81ab92ed17eb5b4f5",
    ".manus/db/db-query-1780332595431.json": "e3439f7d5ce659f2509db9367847e39fd80ebd1038114f4e4fef91f17421d88a",
    ".manus/db/db-query-1780332600955.json": "6fb1764338be8cb8e703c7ca616305c62c7bbea57f1097e3263a7dffccd3d7db",
    ".manus/db/db-query-1780335569979.json": "eb8849167d129f1f7c29d8ad48d5c33d79309af4c26fb871add07b7ac821e54f",
    ".manus/db/db-query-1780352212686.json": "f192fc4dc35380e10218e27f26da98eae56fb6a65998329ffef9e2897ba66f39",
    ".manus/db/db-query-1780354451650.json": "6127c8a1377035a59a302e4e5a941f2b4c5b2c3666be0ba8bc1b7e621103bc33",
    ".manus/db/db-query-1780359940650.json": "b03f8a73d9436179ed955c38205742b4f67e41d30f63d75dcb435afb84475aa0",
    ".manus/db/db-query-1780362438718.json": "91a9f54adb6e4a4349f3bb343392b4b710dfb06d98d8dfebd747263de7435ed3",
    ".manus/db/db-query-error-1774858507244.json": "fb2ec054d80eb9613114af04c14c3e20378adcf326778e641476dde44c44ad9e",
    ".manus/db/db-query-error-1774858924311.json": "c01d57a7411425b5bb4249ac3bb8bc972a0a1b3b1ddb74b51cc74f18b88caf85",
    ".manus/db/db-query-error-1774864725562.json": "f00e22b578236ecfc42aa4ee7709cf4d55563dda340722d18a19cb802b8fc1b1",
    ".manus/db/db-query-error-1774874886266.json": "fd629b9d1696815d26db97532ab4bc245c30de15d8c4eee85174ffd13a44d45a",
    ".manus/db/db-query-error-1774874894572.json": "e1ae2e903a27fcd496168f7e2336cebaa51f6c466e935075c364d734ec793bdc",
    ".manus/db/db-query-error-1774886111690.json": "9459ba35b92984489588156a39c94bfa341116dc14b242fa4d27b2305ce46028",
    ".manus/db/db-query-error-1774902535901.json": "47dc6d314fc050b8dc1e0dc2133f7ccc86385d73babaa676d53c59ff76a063cf",
    ".manus/db/db-query-error-1780332039344.json": "8401a67efc4927cdcdb1325c27afe61f172c323fee76f36883fa3f99d6ca9905",
    ".prettierignore": "17f593918ed38aec9deac4301d519a4349172c649d1849ce17190cedbde33228",
    ".prettierrc": "087532218269eb851c22dcc3d5234ea46bfa513b494a3d7b167b1c1f48c410c5",
    "DEPLOYMENT.md": "ea7cc8607ef3f2baafb0fd9f520ef1c62bdb2c7ca7d99308db5ca1e354912b73",
    "Dockerfile": "7dad9bf2f813b27a7c864a6da4015883770a5842f66173b2ea31487d33b0fd4d",
    "FAILOVER_TEST.md": "ec8ac7b2db817cb85d811359f1e2c19d8dcbec18ba6d05df42da5d1cb1517348",
    "INTEGRATION_BREAKDOWN.md": "0a742c7c508732610819ebd4ae71330d0b895c9c941ea98e044d74c2e8e61733",
    "MODULE_INTEGRATION_PLAN.md": "18565e352a917cd8901f765b3b1be3906079796cd83a3a664030b708032165b4",
    "REPLICATION_QUICKSTART.md": "2081b8ecb519e7483ad837107f932b4412a6374ded7dfd43a0b3d6bae523a198",
    "REPLICATION_SETUP.md": "4a13ab8d6a2f13d12522fc0950cc9dcfaf0f80cc88a91796f895d10caf8ba722",
    "WORKFLOW.md": "f46530ec8a999395260a44cbe81cd308accbb9cec04cd4ef60d89a5e2ad1725e",
    "apply-migration.mjs": "295dbd02654a3947fbb6ef907451639622b8dc9ec29f6630fdba6ad8d0c919aa",
    "check-db.ts": "bcb3432d6235f5f52c1aa3bbc08ee415f4b79028330ec506a3bde3696857d8b1",
    "client/index.html": "b6da51cef26b52c503eee5dfbe473f4bd51141b7f196ae8003a949ca561a3d79",
    "client/public/.gitkeep": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "client/public/.well-known/security.txt": "a33eb930808284f08b04f4735bdac5db2cc97309604ef580264c622239a6ea7a",
    "client/public/__manus__/debug-collector.js": "e95d3246bc3757b46286221060b7346ea59fb6a9c94aa05f5eae7e7e09877d1b",
    "client/public/favicon.ico": "b2a3bf97f58f91402625aac4bf38cf097f7dc2614f49d97562e7aad935f2d2df",
    "client/public/logo192.png": "a00539c4de4538001d1aeb217b943e626571068bcf59e941f62a2344505d8f37",
    "client/public/logo512.png": "59c05c7b48a30cf1acd839290d04da9904f6ce5fe9c7180522e4ad15c78745b1",
    "client/public/robots.txt": "afb4758ceb52f34200865c972f2eb96817dca381f8bf29a70a2185e1db471dfb",
    "client/src/App.tsx": "999e346cb76fe4260972e3f4e1f521cfe8fd841dc2e35280bcb3f214c96c699d",
    "client/src/AppBootstrap.tsx": "33987eb5571b9e787eb46a54a24298a1a24f34f151fd691807ce005e8c7a85cd",
    "client/src/BootstrapShell.tsx": "76cecc6e3fba9accd855c4c6326d01510624135b2102117df59ee63104ecbad2",
    "client/src/_core/hooks/useAuth.ts": "97534ac55b7a4e124c7749f71f41fea05552df3d5d0bcc927f53f9778a527739",
    "client/src/components/AIChatBox.tsx": "c97ae745ae8f4db0b5e1a96d851fe9fd6943c53bc1bc6c28603bce36058ce28a",
    "client/src/components/AfterPurchaseWorkflowEditor.tsx": "36b8121bd9034470304099e60545012da1c9a7252015cdec10047c2e13b82a3f",
    "client/src/components/AiSourceFileReview.tsx": "74be0c80fed0fb49766f5ccd496fd24ed4508e830c43100d0c25512608ca81fb",
    "client/src/components/AssignmentBlockEditor.tsx": "8a938a7a7654df9ab2c450244590c7d2fab646699910cc6be1a715d039319768",
    "client/src/components/AudioBlockEditor.tsx": "7bb61b61f74b2d2ac1c4e31dae5f68d1f4783178c6583f7ac10700743b4dbfe4",
    "client/src/components/AudioBlockPlayer.tsx": "641206331f94f4d9354d4712a7f88293d132a9542ce8d478c1c335d6a2794204",
    "client/src/components/AutoSaveIndicator.tsx": "187b55ea9974b789ecc3d402c9ffa40a1fc95cd406e33b7ef808bfee0d8d1ec2",
    "client/src/components/BlockPreview.tsx": "4422dee33dd04f11bf90da5b03a540a856837ebebb0cb1a37736448c143aad9f",
    "client/src/components/BlockTemplateLibrary.tsx": "932e67dd2cedd03a9a701e746f2f2d68bf06aa4328d7bfead4f453b5b53907d9",
    "client/src/components/BulkCsvUploadPanel.tsx": "c8c9148f9d7fb8800b8a5c9b64f51e5d0b9d9be39fef23ebb16851e3d616dbff",
    "client/src/components/CarouselBlock.tsx": "8acaf953f9b86361648ba624b5cffda84e5cfef8988b86c6c6148de920a3da8a",
    "client/src/components/CertificatePreviewBlock.tsx": "ccc6963de84e6a529c9fda37e182bfad02427cbd1cd595b410ca59de56723028",
    "client/src/components/CheckoutFormBlock.tsx": "14e616cac9352ae0e394d1384dee4e423484a16fc86493e81cfc12432f7a84cd",
    "client/src/components/CheckoutPageEditor.tsx": "37bb02abc861d35ed77ab5001f95bb55ff91010201d1fd92225ea0e0b4c41d86",
    "client/src/components/CmeActivityFormDialog.tsx": "a11ea0d7688119bba197a502766c5b80ab4de7f48813a4b25296bfa181393552",
    "client/src/components/CmeFormTab.tsx": "5c12f507b9c9d9ebd2b92faaa1ad66bcb044ef1e951ae238c1edec870f18d2c2",
    "client/src/components/CmeSettingsSection.tsx": "56223076cc1399e2c0f2f9c6463da2fa6a5451dfa8905ababcac87ab64b85e56",
    "client/src/components/CohortSessionsCalendar.tsx": "0ee40cb695cd994cf4e787d00ae455dae27cef83e06ceea1e33b15b39cf2ef47",
    "client/src/components/Course360AiIntegratedReview.tsx": "352229eb44f0191d32909f59a4626ae336ac3fbbb1d8b57fe416bc61e1983992",
    "client/src/components/Course360AiStructureControls.tsx": "e96a46b0cd0a7ed9ed9e3120ed2484e205e1f440556ef9448278f2d2da07813a",
    "client/src/components/Course360AppAccessNotice.tsx": "be05e8d37de9716fb8d8c5217a64df50cb0b20bc060ab46d292da62a5236b2c0",
    "client/src/components/Course360AppBillingRecovery.tsx": "a6a79653c13274afd3339caa06b9b27fa50260d368f9ae64c3d8ad25f8a39e54",
    "client/src/components/Course360AppCheckoutReviewDialog.tsx": "bc603bf47c4dcc4821c36233d20d84362ddcf9555033e54a79a4d8fca9bc1eb2",
    "client/src/components/Course360AppSkuSelector.tsx": "08d65d040b9b2353f0f71efc18c73f04164002f20f3b18373c715ad0bcc1efa3",
    "client/src/components/Course360CheckoutConsent.tsx": "c5c48ed474b83b8a2dd5826662660979b98524922de170488bd8c7eb2681765c",
    "client/src/components/Course360CrossToolCheckout.tsx": "a867952a267fed8a176f5017dc9dae0090bda511be0fb5c448504ebd9b8ea331",
    "client/src/components/Course360CrossToolOffers.tsx": "8e2cf0168b0f17337e7240a7481f9dce5da87f94fede2f164ad1634732075760",
    "client/src/components/Course360LaunchPaidToolsOfferSelection.tsx": "1e44552f0d03ca670b960fd6840bcfe537c2fc462a262daf1be5626eaddebacd",
    "client/src/components/Course360LaunchRepairInvitation.tsx": "9be6a613fffe3ecb7c6163e861d83641c3e0cef6a69d2c1a76925c1b32e677b9",
    "client/src/components/Course360MarketingTracks.tsx": "36a01b5ea4092a9421b6032c97422709aeddebca56c3ae4136dce00927a5652e",
    "client/src/components/Course360NativeLessonQuizControls.tsx": "bf932b744697adc03b0e093669075f43c2057087f156aa3ea9d18364a1e85fc5",
    "client/src/components/Course360NativeLessonQuizPlayer.tsx": "cb7362eb3ca0029bbf038867f7234dee8912d51267a9da58e48b2efb8109589c",
    "client/src/components/Course360PaidSchoolClaims.tsx": "33e7f2335d670c3b9be049ba6e76a7e504990ae9f9ec365f9e54af2939046e41",
    "client/src/components/CourseInstanceInfo.tsx": "77226ee39f7bb098bf98e24c9b20afcd3f285234bdd6c0a5d4cf12702611d137",
    "client/src/components/CourseWaitlistTab.tsx": "dc8089b6e86a26c94d2a798eb6f7d91cf843f4c9565eaca8e84c085494eb003b",
    "client/src/components/CustomVideoPlayer.tsx": "8b9b9633236cdb4aab28b29bc02925552fe0b9b980a890606e8d256de31c88d0",
    "client/src/components/DashboardLayout.tsx": "87f30395076bb5e54911f907456d4616e94f2f117f4772a3fadd0e0e8d94e70b",
    "client/src/components/DashboardLayoutSkeleton.tsx": "7b6eab8ac4d4118bdf2be88f23e7db5318d975ac03e6451f773d5eb15feb34cc",
    "client/src/components/DebouncedInput.tsx": "eb2f87d002f6baff78a9ed00d6708b61e416f6bedd09961692b97be2248be73a",
    "client/src/components/DownloadPage.tsx": "c647be519564d5a1fa009e8ec3b06b1a9a42c583b2730ce300f5cab16bb593b0",
    "client/src/components/DragDropUploadZone.tsx": "8a438497da2c9df44a752809185bd61ef9538a87c307469db39fd0aeac36f16c",
    "client/src/components/DynamicFormRenderer.tsx": "ec0782db4863e6795130b56137a53c92b53fe3e347f7c326fc412c531be7666f",
    "client/src/components/EmailBlockEditor.tsx": "7306708b7af831f8c43e9ad286582724c6514f5b5de4dcd40785fcfae2bce231",
    "client/src/components/EmbedSnippetPanel.tsx": "858b0cd31fbd7e851c8b6cee6b5700240ce432f0b030a17226602ad427be3713",
    "client/src/components/EmbeddedCheckoutBlock.tsx": "e8843b39dbb5e9eb609236f4d865e862d45202d6d70d599540b43d7d0df3a587",
    "client/src/components/EmbeddedQuizPlayer.tsx": "0bada80dcb8cf8511cf3cfa63e6dcf27fcb53a9b8812045dea0ad5ed0dd83ff3",
    "client/src/components/EnrolledAccessBanner.tsx": "dbd213461ce873bd0504943dbc907bc3ffb0898452b6230e1a233c3366cffcb7",
    "client/src/components/EnrollmentGate.tsx": "119dc9c8b4b38ee3fff75bce232da705383d76166e48ae0401597621545069bf",
    "client/src/components/ErrorBoundary.tsx": "f3f067db6dc71753f210c7e61e1dae6eb763f0183897fa0e34aed456ad72f09a",
    "client/src/components/FormPreview.tsx": "9892d911834df0e49809a2298d850c58053c50074642dd18a1cef2d7c64f7d22",
    "client/src/components/FormResponsesTab.tsx": "6e4f5d0548d2b875f7920a2bb686b65ba603b541a1313611d47da74e5a3ab905",
    "client/src/components/FormSuccessOutcomeView.tsx": "9f0e43332546ec9df826333ecd69f08ce67073e68dce0e234b415b21738b40f9",
    "client/src/components/FormSuccessPageBlockEditor.tsx": "1c69ed634fbe5b8b45fcc4ddf1873de3b3b2e8ffd32a9b7337d716ea3b2bedb4",
    "client/src/components/Funnel360LearnSettings.tsx": "31af946b1ec1541b2445054670d9b33b993dfb41f673ee5163cfe71787c0152b",
    "client/src/components/Funnel360PageEditorDialog.tsx": "d6a3995ce266bd3c54874cebf325f4fbc0aedfd77d8d974d751de094c306cb44",
    "client/src/components/FunnelAiCreateDialog.tsx": "7d7c45bc7f3564f29f5beadb22349d4b3a748e695b5ecf7940a9d010405da076",
    "client/src/components/FunnelBlocks.tsx": "ebc9aae2bcaa37df7cc0c7f376ca8da07defb736a342573a6cc256750eccf4c5",
    "client/src/components/FunnelFlowDiagram.tsx": "51c12352da1ef8d2d4892a0a7ba4f57f34e00fddadf745a9277a2849571e09aa",
    "client/src/components/GetAppBanner.tsx": "7210e27aefd2cd59ceab1bc18cff30a5a848c82710840904b0617c3cebd10df1",
    "client/src/components/HardRedirect.tsx": "315cd8ea00ae49920794f43bc109046bcdfac3166ebf203c576275ec5e0c5b2c",
    "client/src/components/HidePricingOptionsToggle.tsx": "af19240f247252ce5aac056995ef2d5536a86bff1a94b34758d13f4ae51ade42",
    "client/src/components/IncludedItemsBlock.tsx": "d2c9b5757040c3a6adc72503b58a9e3881810e8047f5500a75f8b89f3f27f524",
    "client/src/components/InlineCheckoutBlock.tsx": "63ffe3602ff3eef416ef5d2472c87941c7d71c05644344e6fbbd9d7efb35972f",
    "client/src/components/InteractiveQuestionEditorPanel.tsx": "7a30224156e86e86d12ce597302a08661aea0634efc3340c374b8d3eef6c87b5",
    "client/src/components/InteractiveQuizQuestions.tsx": "3b9d494f47db1492a22f23dcd508ae832000b981b2d8eec5fc1cb63243ff55e8",
    "client/src/components/LMSLayout.tsx": "50dff0269cf8ff679df53801160f8e4b53501fb133f5262f85b3a549c2b25fea",
    "client/src/components/LMSSalesTab.tsx": "4478254d7f133b496f1f5a181f05cb5fdeff59d4521cb46d12ca310da1c14f08",
    "client/src/components/Layout.tsx": "0b308efb4a0d4106532fa1eef28ccdfab38ded5fcf283b8b8ae39f87e9600551",
    "client/src/components/LeadCaptureModal.tsx": "2f2e911bb2d3f21490ce5c7ebf12d1a1a5f93c21f0c0f00be1c33b9425694759",
    "client/src/components/LessonBlockEditor.tsx": "ea406143090b09db8508de8d5d03ed96b734b246b805b3ed3d5c308d0786dac0",
    "client/src/components/LessonCommentSection.tsx": "3336aa907a7bd8c33bd1939c969bbd28f1f5bb1320d5a8dd454899bea6dac4e1",
    "client/src/components/LessonEffectEditor.tsx": "a3e0177077da22523fd9ac428fc59f0e0410133d94e53d94fe2a4294ddb5f262",
    "client/src/components/LessonEffectPlayer.tsx": "c956faee0574ec4084b630d2be46c53e6d0dc96e0ef6bee30343970d0acd83b4",
    "client/src/components/LessonFlashcardBlockEditor.tsx": "bc8fcc6ee7dd0ada6566ad347d376c4811febcf8071462efd1b0fae219ae815e",
    "client/src/components/LessonQuizBlockEditor.tsx": "7ea727e124763de15da528884ccb870db63635c5009e6ba2d3aad013c03b3d20",
    "client/src/components/LoadingScreen.tsx": "23cbb264a735f2269478bacec580214fa06211aac15917359c568ed49732bd4e",
    "client/src/components/ManusDialog.tsx": "5b1faf253572d55785afaf8c3abdf853a3abd684aa05f6b2e4b5003e0ad4d115",
    "client/src/components/Map.tsx": "931413fea95936e68f872bc34733138f9e11a656446b1a56a98fba9532954e22",
    "client/src/components/Markdown.tsx": "24c94e4bac5cd4760f96a1665acd5bd00b9877eefe7aab656fe2dde31f51c5fe",
    "client/src/components/MediaDropzone.tsx": "f014f3ea249c92e86f15d968df71e5b87fdca0f0335ac3ed2bfb53e7379c0fcf",
    "client/src/components/MediaEmbedIframe.tsx": "ea987157e8b5ae20b16c590a21fc9209502fefc850fa9b8a6ae734229b53ff56",
    "client/src/components/MediaLibraryPicker.tsx": "c9a51ed8baca545df3044c2121e643dc3d5c27ad1f533cfdd8698d4011e5d023",
    "client/src/components/MembershipPageBuilder.tsx": "3814c37f596db211024b61f57bd12c6931670c7088600e791ee91c1f9d8099db",
    "client/src/components/NameCollectionModal.tsx": "dfcb3cd6574214ad170fa6d495252bdf53b7a5e49ac5c18824e498dcde044d7f",
    "client/src/components/NewsletterInlineWidget.tsx": "0f3a78da63a2f71bdcd5740ba0f883ca72c0f0dfdfa1c981cefbd4fa30310cfc",
    "client/src/components/NotificationBell.tsx": "6fa97c538cd789c1ccdabbc5a4c3c9918a7b19bc99936b7c20a9b22f3683c1fb",
    "client/src/components/OrderBumpOffer.tsx": "9b1e542c8dc85795a4295dc1d32ed1ae870dcff4403a012e6a70c71fe9add8bf",
    "client/src/components/OrgSwitcher.tsx": "2ab5ca29832cbbe1c1f1043b1d11d68f63539e7394a4be093cf0c416e4c12735",
    "client/src/components/PageBuilder.tsx": "b56eee10d37cf353a465765727caf857681345786e597f8016f0b875ec9e1b45",
    "client/src/components/ProductSalesTab.tsx": "802438d8396b0c1955d60dc71b2b5ff82d5d7bc98c72fd0e9e22983fcff25e23",
    "client/src/components/ProductSwitcher.tsx": "2e36f4a0fc61d8741181d19380f831b2f9573967b9a56efe9b7953cd3295667d",
    "client/src/components/PromoCodeInput.tsx": "d047dd74187ffd66f88bb1dae4f709ea26fa5725e61f49dd7cda06dab1a2b1da",
    "client/src/components/PublicLandingBlock.tsx": "2fe514b7fb408165157142c60ff38acd0f9c911deea65278d80a28b0c383f858",
    "client/src/components/PublishDomainSelect.tsx": "c620ffe232658636823005351a98ace035bf3a4abbeefe8902d7ab9023974226",
    "client/src/components/QuizQuestionGroups.tsx": "ddad4ad76f34552e854f1ad38e53f228fa549e81c18cd08074c2c08b560b2d14",
    "client/src/components/RelatedProductsBlock.tsx": "d06f2639e4cc24cd64797360ff1a42e13758f4e754ae31b79942844b79449ca0",
    "client/src/components/RemainingSeatsBlock.tsx": "7db3d1b5b12b7d7e282c5c2be6d1e9371fffee58ea3c8db230d5f7e89133b91e",
    "client/src/components/ResponsiveEditorPanel.tsx": "608a315a871b6d548450050f533c8ec4a4ea7428b71c34595f9ef1f285de9a76",
    "client/src/components/RichTextEditor.tsx": "a9d19eedd0dd553a7c6d60788b9ce634f9ed352e5d529ce55df443073b9ff7af",
    "client/src/components/RoleGuard.tsx": "d2753e2e20f41dba52f5371bb1413ff1276170b5039caa5d2410b20abed64b56",
    "client/src/components/SchoolMemberLayout.tsx": "e67cde9f00b3ba9525f18b0fb4f3f803f78c3cae9ecb664e5a480b8c10955f05",
    "client/src/components/ScormPlayer.tsx": "d08a65882970760d0fcc9d35fecfc137e91a3cedc5659f4bb902065897ee00de",
    "client/src/components/SiteNavLinks.tsx": "2fbc050a50c1d7ae4509e941dfe32702130233c9105b920fe16fceec3ee5a64e",
    "client/src/components/StudentLayout.tsx": "012fefd8342ab5b3b9b7849b4e00815ca6fc287dbc3cfdaae3ec96ba4746f570",
    "client/src/components/SubdomainThemeProvider.tsx": "3c8fd5bfb756f16ccffdf24af254fbfb73ddb926adb04b57c9fbcfa4c677c7c4",
    "client/src/components/UpgradePromptDialog.tsx": "f81225360f07924a4e12f6e171367a329375918fb3ddf705b17a35e1329c78d6",
    "client/src/components/UploadQueuePanel.tsx": "668ab7e11b3f95e2733529bea138e4e8c302d5ea93c5fa79b536079909962817",
    "client/src/components/UserDetailPanel.tsx": "f4d8475adfcb33b9e6deb711c52af55ef9ea25e78274bbc148fa3eb2c477eca2",
    "client/src/components/UserParamTagsHelper.tsx": "54295fa69ace78a303c3653e94bf81f36f2b85e5733e949120835dca455704f0",
    "client/src/components/UserSearchCombobox.tsx": "a43df6a08b24717deb9ae1a9b29e6758b7c818ed976346c5c186435ae36d685d",
    "client/src/components/WorkshopInstancesCalendar.tsx": "d7a9bffbc5e05827802f632cb3970e05f41ff492494bdc2d7124c78ca404bbfd",
    "client/src/components/WysiwygPageBuilder.tsx": "e14d7cb3f347b8f4ac5d9c0b219bbc8e638b26f7d56f9fb7cd277c1d1045251d",
    "client/src/components/admin/AccessGrantActionsEditor.tsx": "4bd6d041a845b88b2b8f9d59fcba2329de1a108dc71d2417f1cd923cbf75d4e5",
    "client/src/components/admin/ContentEmbedTab.tsx": "a1b2922d49ed5a8dbfb88fd3a53fb74e1a87103d66ccf590adcf69d476359ac4",
    "client/src/components/admin/Course360WebinarDuplicateDialog.tsx": "11f27abc9eff79508e316910ab62171c99a37fd043b0d93ebb7403ffa0b85ee3",
    "client/src/components/admin/FormAnalyticsDeep.tsx": "a8bbb726537dc1fda3feee3858f18f47434b83f3cd0c8b8d71f5cef15b13654f",
    "client/src/components/admin/FormEmbedSharePanel.tsx": "0de1b63ee6dfc6646462f34bfecf8611615c2f108f650d76943dcdc057a30bbf",
    "client/src/components/admin/FormResultsTable.tsx": "96f519409c6796c7a20a1f52b49ebef929be537dd75a0653f68cae1a1e9f3020",
    "client/src/components/admin/FormStripeSettingsPanel.tsx": "54ba46f1eaa646fc5f82b31983739c5072b27e260222bb598e61f82020fd285d",
    "client/src/components/admin/FormSuccessModulesTab.tsx": "98538701e631f8d6ffa4cfb0a067f07ea790c24ff3f21952d7b791e623fb78fd",
    "client/src/components/admin/MemberAccessCatalogList.tsx": "e97e722f21507d034a50b57da5f5f19876d6015817627549abf1164862cc5302",
    "client/src/components/admin/SdmsCmeConfigPanel.tsx": "f481c41bfb083a53e52cab9ceabf2b8c60c115b98bae1b4db3dadc1dbf9f5b58",
    "client/src/components/admin/SdmsCmeUserTab.tsx": "5135fd6db72294fa68de4f51653bdc12023ba7e43076437d0b855a61e920a2ed",
    "client/src/components/admin/StripePriceIdPicker.tsx": "c405246f35b0f25cf23c3ed892af68f82e4906f06770b153f41ffc5b43d4fe03",
    "client/src/components/cohort/CohortResourceCard.tsx": "a4480189ab3f43589ff6ee0341153fafeb9e8b0f8df1eb0890f9760c8d230ba8",
    "client/src/components/cohort/CohortResourcesAdminSection.tsx": "f8bcc9cdad6c33e6db1b83ee08912f4091eae17c75a621921fd3dd5bc3f8532e",
    "client/src/components/course360BuilderRepair.test.ts": "d6eab91b99ddb2adcc0fc14af876a7c25b798cf72f950b0d737e9d5aa9097d0c",
    "client/src/components/creator/CreatorAiPptxControls.tsx": "b1f4c991806a82fd6b3a40181fbe33d8d3d00a02d3ffad3f7c8979bd0665d2aa",
    "client/src/components/creator/CreatorBlockView.tsx": "8ab766425b0c405004b90e5ddf2c29d983398a6b3ec7945f212102ceabf738b8",
    "client/src/components/creator/CreatorInspector.tsx": "cccdeb54c90793379fcd626991429900ed1731ac132cb298bcc7bec4d9b629f3",
    "client/src/components/creator/CreatorMediaPicker.tsx": "aedcc2e61a110431eeb7723cb19145ee12fe76fb85c0624c4466e4f2bc2c62a4",
    "client/src/components/creator/CreatorOwnedImageControls.tsx": "a5be6f0de7297fbca419830ad4dbcb039c2767085994f068dd45327b220a02f6",
    "client/src/components/creator/CreatorProjectSettings.tsx": "8846a62a5516e6c052eeb41530742abd3ede24fb21deaa2b89d720222f39fcdd",
    "client/src/components/creator/CreatorSchoolPublishControls.tsx": "cb00f6cbfa11b06fbce790230586347f023d1229b68f0350c91e39250e160531",
    "client/src/components/customer/AccountSubscriptionsCard.tsx": "64ca53f921286ef7a20179aebcd772879667e671e67c24741d8c6758e5502db0",
    "client/src/components/customer/SubscriptionCancellationIndicator.tsx": "8be22b9c63985db233d35fb21e05b9b88ae46c07b776ffe46f500751e9916e03",
    "client/src/components/lessonBuilderState.ts": "ed3552a13f6838e2ed8dd09b30b24db76bfceeb2a35723dc489e79fcf33e2f23",
    "client/src/components/lms/CourseOverviewTab.tsx": "bc0501f97909df0e591f614b5075718f17feb73ec0e77571d888ab8c35ff5169",
    "client/src/components/lms/LessonBannerEditor.tsx": "b9c7886cf0b2ab9e79c616c9ce11b1fa4f68a8c77b9b09a6b840f2952dfcfdb3",
    "client/src/components/lms/LessonEditorSheet.tsx": "0fb679d549869a5c0c84cacadcad760f95c1f820e1f5b3d8dd32d23ae6dccaa6",
    "client/src/components/quiz-creator/Course360NativeQuizReviewPanel.tsx": "723dc3eaff06f966b87205eb5d9cac900cf41d84a46abea8b67d56fb4a1d83f2",
    "client/src/components/responsiveEditorPanel.css": "193308f19aa0b4211e95b026956d7f9ba5a6e7ccc8f737bbe5b91b5eca820d8f",
    "client/src/components/ui/accordion.tsx": "7b96cf50388ad3d07be64924ab33ba5f63b79a6a5749ebe4d31c789c0bc00d44",
    "client/src/components/ui/alert-dialog.tsx": "aeecd7967eb0be3bad2753b6633d9a43cc4c08cb35de872ffdc0b9f2b6a9b26c",
    "client/src/components/ui/alert.tsx": "eccfc7f6ca9d51407cb413a3ca4b5ac721898ac93d38e95c02c35188ad674abe",
    "client/src/components/ui/aspect-ratio.tsx": "654f5d6e9ed17472305d7e6fc5de30453875ffae585f5d064aedc9e6945bdbb0",
    "client/src/components/ui/avatar.tsx": "c2382ff71d7ef3492096ed6ef35bf82e1fd421a81d55ca80453f5f5138eac360",
    "client/src/components/ui/badge.tsx": "51fd797c59e63d164ade736769f19f26e41c157daba29aa0b327b3b226f4d4ac",
    "client/src/components/ui/breadcrumb.tsx": "dd84657e30691ea7f14a785c13b660d6cd626c08ba1df8439c3eca858ee3cd7e",
    "client/src/components/ui/button-group.tsx": "ba1d824f0f4d8b5dd78a80fa766e3543eefb9173143652be2c7cb765af1864f5",
    "client/src/components/ui/button.tsx": "b08b4785e03566c7a6063b3d57234deae41649676870cbbb9ab2448d816e1739",
    "client/src/components/ui/calendar.tsx": "89308bce82e8b23b611cfbc88bc19f7b341d7109ab9a2838c04cb50922113501",
    "client/src/components/ui/card.tsx": "1397e7d264d90162220ea7473b311e434651886267c71e7f58d4488be9d8ff39",
    "client/src/components/ui/carousel.tsx": "42f66e6fde568c209df5d58a4ca13c3ae92d120a04fd99f7be695d6a570ef0a9",
    "client/src/components/ui/chart.tsx": "47c4de202fe1dc229af94d2c86197251d279bee131d2a6fb75ab9e58cec71aab",
    "client/src/components/ui/checkbox.tsx": "4fc309590e66d3c41e3be5fb73f988b0e916e7bf5fff321c22c3a64cd4fe97cf",
    "client/src/components/ui/collapsible.tsx": "95b5b9ea89a4105045c58b7eba539e57a1f4abc5a54d43ea0f7168f46b645eeb",
    "client/src/components/ui/command.tsx": "47910540789d4de9e890de63bfc0046f9cf6bfaa86d496a98c79622900f8520c",
    "client/src/components/ui/context-menu.tsx": "fe63c0a0dcabe749874ad19e07dee8418337c62dd64452fc08b5abf27b49b9eb",
    "client/src/components/ui/dialog.tsx": "3ffd83bd2940c1191fde091bc47311aebc2b79d78824965a5c446115e58190aa",
    "client/src/components/ui/drawer.tsx": "573deecc31f90fcd96f53a37b2e5363eb326fe737cbdb28cac38a5d014734fc8",
    "client/src/components/ui/dropdown-menu.tsx": "ede99252b737a29eb1f05370956e2b842be161b6a661f1429155ac561653d029",
    "client/src/components/ui/empty.tsx": "c0b612929b15fd498b984d8d98d1b082a3eb294be5aa8eb9cb53b67cf152f465",
    "client/src/components/ui/field.tsx": "f093424ca5eadf43d46b020ed780aee7aa5f6d90d0b48fb50c031e3d7b0528c7",
    "client/src/components/ui/form.tsx": "0157362d572713567d989b726277879e75c60c24684ade4aef854867dc2fac48",
    "client/src/components/ui/hover-card.tsx": "bdfe831708e7de6b9fbb14d8fe5af5a0985f67cff3c2b5755b4b570c3b4e7ad5",
    "client/src/components/ui/input-group.tsx": "f62f2be2ad4c2c7711e7b25b0d6c03572f7871cb4022e9f4f6860dcd77dd9e57",
    "client/src/components/ui/input-otp.tsx": "45fc7fed882aa5024d8eea52d9b392d13b1d80f2b7f846365bc2586e3d16253d",
    "client/src/components/ui/input.tsx": "0aaad971269e84519fb14928a70777db539b4cacf9f145fecd905ba483a199c6",
    "client/src/components/ui/item.tsx": "89f2ed48c2270064d63e0a40f755c1da14e99e7db46bceac56d6dee7b45b8798",
    "client/src/components/ui/kbd.tsx": "4f8f3e521b2b007643b8a2c8f86cf547bd87e703dc2bed067083ca48f901d6ad",
    "client/src/components/ui/label.tsx": "7fdad17d8e83912ad0cfc372c551a901ab98523ef17c0792a17c592a147db732",
    "client/src/components/ui/menubar.tsx": "53fb1c058fabaf0cfb3fb2cfdb9b17ccc8762376d62cc011150d919209b82c1a",
    "client/src/components/ui/navigation-menu.tsx": "aafccbe2b05d9f80b7d007301b51aaede4692efc468304c5fb11b21cd0c0ef43",
    "client/src/components/ui/pagination.tsx": "8f0d822b4688eb131e37fbf2330e19b269ab6487583be3249b98f3b68bb07928",
    "client/src/components/ui/popover.tsx": "5e7bec05904d9091a7b53963f5b49660bf3564b02a057ef8640ab6855d6e32fd",
    "client/src/components/ui/progress.tsx": "2297e3c13d5b2a04a9164c3900c8cae2e477c07ebed35c4bbda98d1232ab7b7e",
    "client/src/components/ui/radio-group.tsx": "025f03d81d4e304eb27d94e6517f37072a3941df8f8603ac55cfb42b17cd99ef",
    "client/src/components/ui/resizable.tsx": "52e1027a4b4a5f70f0479f69fe40046dfa112952b7e568292727e1618348ee80",
    "client/src/components/ui/scroll-area.tsx": "793c5d69e6e5ce8bcbe453b8834d53f3a90839fc8e8e1f9fe5f77e7626566677",
    "client/src/components/ui/select.tsx": "40945665ec8363e55ae38f26115ee763cbc5548bed585eed569d406cbc4b7a75",
    "client/src/components/ui/separator.tsx": "23bbf3f74d01f55533f6f22ebbc2b299137421e07896cb7af21245756a10c27e",
    "client/src/components/ui/sheet.tsx": "ab22e38f2cf312a31a84fb91f7e912f0da66e809f6e1ae675ec6cf0c8ec0ba61",
    "client/src/components/ui/sidebar.tsx": "782ec3ba8a570c9a0f6ec12d7e1c1efdee5e02eb2da7aa46131c734e7f7bbea8",
    "client/src/components/ui/skeleton.tsx": "1f75b999a5ad2f65e8fb807faa2b3fccef9eb333996fb4c9030575dac7393091",
    "client/src/components/ui/slider.tsx": "9c458646597836916678a9bce2f3064d4d5cdb0c65d32d92bc71f57d7569fb6b",
    "client/src/components/ui/sonner.tsx": "a65fe9ded89363ec546f28401a26caec1a3aa38c52259eb829cfa33723dbe3a5",
    "client/src/components/ui/spinner.tsx": "ecd836d476573adb4403747c3457339276805433c20eacf3408303b76ec283ff",
    "client/src/components/ui/switch.tsx": "688cccb52220e05f6770fb5e8296375f2a784bcf6585eb26a721a9f29361ab60",
    "client/src/components/ui/table.tsx": "085566291cf03c9fea590aa9b77339feebf04cf8ce23494a3667f84bf4811e29",
    "client/src/components/ui/tabs.tsx": "394b62295cee5185e858bcabfafcd5a7287910944c962fbd9c1c06444b22cedb",
    "client/src/components/ui/textarea.tsx": "ffbad961ec02f9ca23f4157daa1a4139960c4477a245c216a793b4692dec142c",
    "client/src/components/ui/toggle-group.tsx": "92e7640e30c4ae3ffd775e9a3d845327c26d9ce0f9f39555c2e7cfc2c8671c4d",
    "client/src/components/ui/toggle.tsx": "a922c5e0534b9fd556ff8a8b56e25f7d24544be6050472cdd1ea003b8a0f3e47",
    "client/src/components/ui/tooltip.tsx": "6f0c581e2018d676e43c0b4b5aeb62d3fe68e65907cf748548208d75ac212677",
    "client/src/config/brandNav.ts": "5cc40c576824c093394e55cceae85b851646745abb405ee1e559e456de0cb291",
    "client/src/config/platformBrand.ts": "521a40a69f6b278ae7f18f91ddea89037704ee1312987db68bf22686383f1eda",
    "client/src/const.ts": "302e95c5443632615a7891345fc265c9e1805b2d43821e6ec8e061de7744e8cf",
    "client/src/contexts/OrgThemeContext.tsx": "7c4755fe35ecd2010ab32502379608439221616e5de2775f2f3ab97810f419d5",
    "client/src/contexts/ThemeContext.tsx": "8238f75c2df23b89a01534aa204142b6aa287be71754de69186383cc8ccedf2f",
    "client/src/contexts/UploadQueueContext.tsx": "b61acd6f63d27af5118f458d0353ed68fb4e9acacad0a54de6a1910edaf997e3",
    "client/src/hooks/useActivityTracker.ts": "cd217a0b96c0fff4816447724e309439a2c5c8a87ce83f1c9c0e0aa11de8343c",
    "client/src/hooks/useAuth.ts": "60b0fb6fd037424d8bc099dbd730ca34ff46d20a87b2d6a90c51eb5366ab6c52",
    "client/src/hooks/useAutoSave.ts": "690e79fb43acc936723547ef446d95c6e441853969c738bbf596332ef8bc6a97",
    "client/src/hooks/useBrand.ts": "1e8cfba49ec56b20a96d7a7babcdb997d904ae95d2e5ce67a8c3ddb4082e404e",
    "client/src/hooks/useComposition.ts": "674c515075a2f318d4ec2291313ba552488de0b2c1aac7f36f3d71c4e34d434e",
    "client/src/hooks/useCourse360CheckoutConsent.ts": "0dccefc383eb97944d96d74768004227a55c15cb781c9afba4299bf8d84dd979",
    "client/src/hooks/useLearnLink.ts": "6958b1c33908fc75ce586a4e4017bb991dbc1728f0e135b0763241bbe378075c",
    "client/src/hooks/useMobile.tsx": "464e778a9da49481e3c6dac4f92ff589e01349b33063a74c45435cfeed81e1c0",
    "client/src/hooks/useOrgAuthBranding.ts": "cd86bccc77f0579dd5e3373a6f724b8381dd5f37763b8a2aacb41c22d140422d",
    "client/src/hooks/useOrgBranding.ts": "55010e33cde90740d36fe14562954d351891911333dee0d0d45c0217d55c9702",
    "client/src/hooks/useOrgPlan.ts": "07a3419f060eceac1a982389dcebe24735fc0b2040b31274ec605480279d8c2e",
    "client/src/hooks/useOrgScope.ts": "983250e7b6d83ea5ccb3d6b2b4f57fbd376b296c59d7a10fed5b60676e14c662",
    "client/src/hooks/usePersistFn.ts": "60cc14f39a3f8b212d7baf4beeaf35f81e09a7c78e4154bcca3477e010879511",
    "client/src/hooks/usePlanLimits.ts": "fd7f1c168ac48de2b356059433672f548ae530ab95beb2b3bfc95eaac8b82013",
    "client/src/hooks/useSiteNavMenu.ts": "91836a41574da02b743278fd9dc8fd262d96cc0082c62c559cf2873fbce5dab0",
    "client/src/hooks/useSubdomain.ts": "641a2fa8e7f5dd349a27229eb62cb4fe19f28473bbe73ca745e49d4cef36205b",
    "client/src/hooks/useSubscriptions.ts": "125e62f04abf1cea6efbb1dee81b706eaeecd9cf43a1bedfdd405453fc02d7db",
    "client/src/hooks/useUploadQueue.ts": "f58348632985c700c1bf6aad7af2a549064858a91edc2bf0e7cf99995df3fc4d",
    "client/src/index.css": "fc323b000c9aa5c688f5857d9e786cd063b2f99bd8e16ecc2ccd289764ec1f71",
    "client/src/lib/authCache.ts": "de6157b1ddf24d8700423ae32ede1ac47c7c957bdc4b2e1d591ce5f3cd873ed8",
    "client/src/lib/bannerSounds.ts": "55402a4d57ae289ab54521ddfbba89d008f65967c208415de37bd9e8c6e1c34e",
    "client/src/lib/chunkedMediaUpload.ts": "41a94372ac23ac835be180e3eb5177a0fe3b3cc99d47aaa0fb03e090014b5477",
    "client/src/lib/course360AccountSetupEntry.ts": "7a0d5cdc35c2a6c6fa40d87688fcfa10735981bbbb3923829792ae4e137882cc",
    "client/src/lib/course360AppLoginReturn.ts": "d904846c779c1e1470f0a2966fe70c1c6bb48b0839576a93a90c2d4eff539bf2",
    "client/src/lib/course360BillingRouting.ts": "b4c97137cb55cb5d76574b5364beb3fe1039f3d6ecd51fa27caffd7b220e0566",
    "client/src/lib/course360CreatorOwnedImageInsertion.ts": "78679d52562ee0cb80045eb9ba3ef850924f4cbcb5ae315c9c11c40e347c8dd2",
    "client/src/lib/course360DesktopReadiness.ts": "d75ea3a5dff2e0404c1fe8c4831d309be44b2d4d74742a4e00e4347b0ebef0a8",
    "client/src/lib/course360Forms360Navigation.ts": "efde822d62aa62027f83b29ab8e912875dd90f5d2d8e7fd8ee5632d256db6112",
    "client/src/lib/course360LaunchOwnerNavigation.ts": "45d4b3d7729762177c4723e8d6454f71b2aaa6033d44bcafdb774de5bcf6538b",
    "client/src/lib/course360MediaLibrary.ts": "9928fabe55fca3f54e3f9ee783546c068daaee3e28d7688176735cba6d61f60c",
    "client/src/lib/courseParticipantEmailHandoff.ts": "91403ec6d1e969c344ab5a85efbc9dc3488c349d5f39c116e9ea08b61c9ac8cb",
    "client/src/lib/ctaSubtext.tsx": "693e9a9183c83f924bf20b5a8aaa90465dec73f9d1aa076a90a10fdb4e2874ed",
    "client/src/lib/exportAnalyticsPdf.ts": "2791eb943baa3f72d8b2e1a39243bf05cf17eb782ec29689c40329e5c9fdef61",
    "client/src/lib/funnelTemplates.ts": "148b30d8a94c5c292062abb0d9f207f0a7f2a1737803ddd4785088bd9f03f5f8",
    "client/src/lib/landingAiDraft.ts": "2af5fd7a3a70f220c76622f11cf016064d4ca0906df53f3484ad63dfa792b083",
    "client/src/lib/magicLinkRouting.ts": "f9fb96aa8e35026bbc8b594e37848c432a59899ecb062a43982f1df4072830aa",
    "client/src/lib/mediaEmbedUrl.ts": "96c5649974dfb60df41f88a56afb3e042681d9008d81d322a42840f042a7e33f",
    "client/src/lib/orgUrl.ts": "cdeae8701618c2d85ae6ef2e26defe87c587b8a4b669517f3042a87220c2ff18",
    "client/src/lib/platformRoot.ts": "4934772ccbe4530ce63e7d08d0fae0d64bc7b40290e04b6f06f1f88e5ba93d3d",
    "client/src/lib/sanitize.ts": "5ce8513bddc8baf25f2607517784be24fbf19c6a1bd13c768343fc724dc85ea6",
    "client/src/lib/sitePageDomain.ts": "6815fb96287bfcb81837c86fd95a8647db8e73408e2ffd88f9d95ff80af4d4ff",
    "client/src/lib/studioCaptionDocument.ts": "cf58e82fdc4a19fa5390624dc5026dccaa6fafbdc63e9ddd3d0ef351fc6ed4f4",
    "client/src/lib/studioCapturePersistence.ts": "0ba1a755e9bb82953e8fb00d62ae8f46b00df952de510c05c8cdfadf0e247628",
    "client/src/lib/studioCaptureSession.ts": "26607b4a5a0b0b18d1fef6a3cf285f79b6c3466fef5ca5002b5b793ed9695411",
    "client/src/lib/trpc.ts": "d883ad43f46eaf73342924feaf5342ce601d04abe1a828076625071931cc0ef3",
    "client/src/lib/trpcEmbed.ts": "806d88c2d90eb0d8d2cc3c898e9ed43b003220f7438716b129f7e6e8972ae588",
    "client/src/lib/userUrlParams.ts": "00bcf2b5408ffa025136bf691fbbd3861172c6b881974be823be35b6ec730a03",
    "client/src/lib/utils.ts": "d1f1e0d62cb8d8d1e04c26e14de842d8a151f75812d81b046c65b5d1fe8e4b27",
    "client/src/lib/videoTrim.ts": "4fe725fa0dbfe32fa511d56cc0f5c3b3344b07d5bc87ab8d30e98aa85441667b",
    "client/src/main.tsx": "8e7846f47e4afbad661b536ef8e65d06645baf98a6139a50069e3d6f77a3626a",
    "client/src/pages/AffiliateRedirect.tsx": "dcb5e28b040621b5ae1210d21b75f9f34c457cc90306db30b9a192b49bc7ea31",
    "client/src/pages/AnalyticsPage.tsx": "e280c3bc5d70ad9b41962f11b7e53a7e9a31a8dd7fcead116b2a05c8113be55b",
    "client/src/pages/AssignmentDetail.tsx": "f0b520eeae98140db7cc7a91f525a32e19c700d0f5e72b9f66ceb6b044ee6a6e",
    "client/src/pages/CmeDisclosureForm.tsx": "3e60c7a67d7bb06a14e0e1d962e76222f7c47ab656c8337a8441540642fd0172",
    "client/src/pages/CohortReplay.tsx": "822f1e5221fe21fe9e39c7ee7100f4ecdf3f1aa28af8e7c001754b6716bd4b16",
    "client/src/pages/CohortSchedule.tsx": "b08efc96cdcbe11bc301b0ff5f1587384bc423b09dce97d868991a6e3e511fbe",
    "client/src/pages/ComponentShowcase.tsx": "4e58f98a2e5a95d87903e3761620daf4e07e7c3fe66a509155448b087d84e888",
    "client/src/pages/Course360AppBillingPage.tsx": "1433bee04f935d0e6ac0711a2b43173407624ed68001b3e2ed0c94a40d876a41",
    "client/src/pages/Course360GuestPurchase.tsx": "37a119c723d863b99d780010036ec77c00a22d175622114347eaa0707f4ea3c8",
    "client/src/pages/CreateOrganizationPage.tsx": "0867b469586d7db23e27cbdfc92c97d2826d10350e289b7ac6fb96b4e4f478a3",
    "client/src/pages/CreatorDashboardPage.tsx": "0aa61cb28a6f48eefa5ea4a7063314d232024e00c967f9ffa56227a422bc7ea9",
    "client/src/pages/CreatorEditorPage.tsx": "0ab28510fcecb1ba4988ef1c3f4f5ef3ceae092f7b0cf4738c7c9499361601cc",
    "client/src/pages/CreatorLandingPage.tsx": "7fba6710c601a9025b4aefb3ef9f66a2b670ed0b08abd5ab3fbc5e0b20af4a5e",
    "client/src/pages/Dashboard.tsx": "52a95fa377f102e74385646ee25478df200e8266aeb7279b91e8fb984903b574",
    "client/src/pages/DesktopDownloadPage.tsx": "fc0324981b2b8d0df57d915206eb0db5ad9086ebbbc710637eae014898413aa3",
    "client/src/pages/DigitalProductSalesPage.tsx": "e074b3996d770d75437671d2b6012ba6b00b3b816a294d87632983c5c056b744",
    "client/src/pages/EmailCampaignEditor.tsx": "7d95d2d794b217bec2b405dfa151fad0c99fdc363f77312cbd02de46f35a4b34",
    "client/src/pages/EmbedPage.tsx": "7db1a0cb27b9b847ceb1bf3197d1493354724ca4f954cc6b533e4c83fed59622",
    "client/src/pages/FileDetailPage.tsx": "76e7b120b29e02828741f68a3633c9253e79f13595bc5c28bdc66d0e746c7e54",
    "client/src/pages/FilesPage.tsx": "c8364f3dc9de060e569a388c7fa74debb7458cf39df0d30a69707ced6e5fcbc8",
    "client/src/pages/FlashcardsPage.tsx": "6f0698034c9ca614bf9b767771535c6326df59e469dfa54afe22ea0440f69a20",
    "client/src/pages/FormPlayerPage.tsx": "5be9f2c48f59a8d94a1adfb230d6b23572610745b9857dc7e58f4c14ec1de527",
    "client/src/pages/HelpPage.tsx": "6b61b079ea94ca7ee90783af9100564a76ec5db9f7e7b6527f52db92d53813ff",
    "client/src/pages/Home.tsx": "04e090e98d0619c586121dd4891e78e1593084c185543de3bd480b732dd69337",
    "client/src/pages/JoinGroupPage.tsx": "6b2f46a0ce5ecc69c7ef29e2c851acced635044d2425618160deafb85a7f1307",
    "client/src/pages/LandingPage.tsx": "fb9331301824fdc493cf4a3f2d0fc7a704f2bac8da017afd573be031c240137a",
    "client/src/pages/LinkOrganizationPage.tsx": "dedf7acf0344923221c1f3a5e2e12a4b31efc49c8ee4ae9d98a71e3f11cf17e1",
    "client/src/pages/MediaFilesPage.tsx": "27a5356afed973592afc039f526cf5cfe76ea6d25c4ab69bdc204d3a48660889",
    "client/src/pages/MediaLibraryPage.tsx": "cabe663fbff2122a009f54a37f8b03987490759883b6689a0a3c25526f76e441",
    "client/src/pages/MyReceiptsPage.tsx": "d152f8287b892ccec74e624960890de0c8e6b4cf6b4ec7c488737facb74219c8",
    "client/src/pages/NotFound.tsx": "4062794318dde4d0a321e0332cdee2cea68d19c1d9d81889ff425b02ed183f64",
    "client/src/pages/OrgPoliciesPage.tsx": "da5b58858aa1b11c1d0696083a338d0dfddcc78e1c4e34a0b957526b4cd7fc04",
    "client/src/pages/OrgSettingsPage.tsx": "4a5cadd9c51cf1de109f54791c648378a8825e2df8ece950aec968a109066373",
    "client/src/pages/PlatformPoliciesPage.tsx": "c2c292c75d32495e0bdd878f0ea363c73e6892ef2b16060f30d097deadccc0a1",
    "client/src/pages/PlayerPage.tsx": "dffb5c9a3785d3d216784c1df08bc970663e43bfa73e0fc290b51c630b6a87b7",
    "client/src/pages/ProfilePage.tsx": "a90727d4e1d4746579e3a20fda7bd43823af58eda55e6dae7c0bfd5a454d4971",
    "client/src/pages/PublicFunnelPage.tsx": "5164e4410e7b1ed1e8f4d58a8766de9d3d52494efb60e0259018405ba8eecc5d",
    "client/src/pages/PublicPagePage.tsx": "242049dcebb46f464e315f8fc637339cccc0c8d88fb086b9e1fe66a545eead90",
    "client/src/pages/PublicQuizPlayerPage.tsx": "abc7c3ce5734b36138d7e8346dba6bcdffacb3ac4583f738f66c4f4cc51c71e6",
    "client/src/pages/QuestionBankImportPage.tsx": "cdcedd7dcf9dd6558d971f7cb278a35ab006a3d3430722cd406a9725e88f0ad7",
    "client/src/pages/QuestionBankPage.tsx": "7d6620c6da905deff28053a0bd7f5f1d5fc0fb9b9dc60d3dd52b7937e5f567a3",
    "client/src/pages/QuizBuilderPage.tsx": "1bd72ab091adf7eb713f234d28725d5c059a7020876cfe7a6420cfba9dd99301",
    "client/src/pages/QuizCreatorDashboard.tsx": "b237b3012a0be607651694facff8110f3b30406f56ad6b8d57c96dca0a015d34",
    "client/src/pages/QuizCreatorGate.tsx": "7be05fe6a20fa589468e50c466b72b15c32e89a34662df80c3da3b5d79c7a230",
    "client/src/pages/QuizCreatorLandingPage.tsx": "b32973f3698e2104674f02d49d5c13b540be068a2a0fb8eecb520e3793fcfddc",
    "client/src/pages/QuizCreatorPage.tsx": "6faa82760826361ac2bc8567292365aa445fb3d0e7126347923eec6f2132f2ef",
    "client/src/pages/QuizPlayerPage.tsx": "ce8a5cdf5f883a4c045c02b91489293ff6ed7f7aa797bf0a7522cbf1f5b81c79",
    "client/src/pages/QuizResultsPage.tsx": "415b96c8518d2b7c2200c540b2efa8a57bc7df2729b9a5a2339048848189dda2",
    "client/src/pages/QuizVisualBuilderPage.tsx": "37df5ca9f532a276127cb7d5e8b75d81315dfc3bd618b6a440e65cc2e9c93990",
    "client/src/pages/QuizzesPage.tsx": "a621d84fdd87f7b27d9e1c702d960de89cd854975a1f98c9bdc2a5079807df22",
    "client/src/pages/RecordEditPage.tsx": "fbadf1d637d5110a06952b0385375de86ea93453113470bfb0ef1932aef3813a",
    "client/src/pages/RecordPage.tsx": "b63df0b886912a31efb2275f70470a81f17c7852174e06cfa62395486985117e",
    "client/src/pages/SchoolPickerPage.tsx": "e7ddffb3aabe45c61e6ff24bdb4ba4f905bdc27b6038990cffb2daece2bc9b9a",
    "client/src/pages/StudioDashboard.tsx": "4063d8f454c61a2bac9c24cae5925d96b55cbd8a79ec4ab087076dbf5ccbc8db",
    "client/src/pages/StudioLandingPage.tsx": "1978c26c501f3e982bc07af33a4e786e6db4bcf76b9bc2095b8b854f5130df03",
    "client/src/pages/SupportPage.tsx": "4a1bee391a32266af2695346b808b236eaaa629298f43e53d069da9e13842a37",
    "client/src/pages/TeachGamePlayPage.tsx": "8d374befaa47f3f855804738d8fb4c27aa9897144afb688b4070be884851a6d2",
    "client/src/pages/ThankYouPage.tsx": "d6ee8cbfad2e5383221f4db2fa870077fa184f521a14667e75931e204ccbf7f2",
    "client/src/pages/UnsubscribePage.tsx": "28cf278bf4805323ab69e416ab3a5b0815452c7b6f5810fa0f08a614beb367f5",
    "client/src/pages/UploadPage.tsx": "360507712f8b799b27adff00be245cb5a25b971fd2b9ebb4d2cfae498d5f6a2b",
    "client/src/pages/WebinarRegisterPage.tsx": "24e4a2ccc2c5f4e5a9337b25440d7cf9f3fa2da1b3daaae96870c7fb1e8e0207",
    "client/src/pages/WebinarWatchPage.tsx": "77dd56f1f41202b13e5b864dae0c23992f61f9947d527f42cf4a41ddb4c887bc",
    "client/src/pages/WidgetRenderer.tsx": "734e2be92488d9b21784b6a5735cc39ca2a5e442d007616c15f838e1b3909768",
    "client/src/pages/admin/AdminDiscountCodesPage.tsx": "07f8dbb6a02ac630eaba41855343d44f2d8ca15abdc4ec379a2444b2b5bdc82a",
    "client/src/pages/admin/AdminLessonComments.tsx": "a55c5dcdcf9c8b7d72ee4d8ca2de8da8b97ed488b90422320e2e0f78d3d79a38",
    "client/src/pages/admin/AdminNotifications.tsx": "c2bc80a026f8ed33be91bb0e83e1ff083877290889187da5ce4f458186d3f969",
    "client/src/pages/admin/AdminOrgsPage.tsx": "b799d862fe4625fee70e86e1a0ef24911f99d3f5df36d74f6625b890a3162b09",
    "client/src/pages/admin/AdminPermissionsPage.tsx": "b09f84e51c34024c5f0b03bfe52b0a0cf587eaa64d1e7c07bc715a3ace5b6786",
    "client/src/pages/admin/AdminSalesDashboard.tsx": "814139b097ab8c4b7cd5b5ac150647d251a76dc47550af45174b5b41dad70622",
    "client/src/pages/admin/AdminSettingsPage.tsx": "ea2a69b4e1990e4dde8cc449b16c2a2a415b9b6544fe5356ce8cb2b736cdc9f1",
    "client/src/pages/admin/AdminUserDetailPage.tsx": "fa87b6bd7c4cc768eac35c0d3db24a5e729b12fecf9fde468d414cf15d2fb347",
    "client/src/pages/admin/AdminUsersPage.tsx": "074ac1c1d874eb6172718a9c623b3838eb20aeb5d8f14f2497d79032dffa57d7",
    "client/src/pages/admin/BookvaultAdmin.tsx": "51d7f7fc5644bd9f4d2c8062d1a9f489554481cd29ab1a179e5a2fa1e56a2af4",
    "client/src/pages/admin/BundleLandingPageBuilder.tsx": "2573c87bd027e368d5d976309fd81d9cc5ed3d6a7039b7dd5b32f9d5c9772a0d",
    "client/src/pages/admin/BundlesAdmin.tsx": "199596c461d67c3e111d2ddd503e3ec3270578488653648b12bd1bbb1d480001",
    "client/src/pages/admin/CertificateTemplatesAdmin.tsx": "32ef64b27bafae022565551e828f449fa313a4011cb3024f9ddc66dd6dcbfb2d",
    "client/src/pages/admin/CheckoutPageEditorPage.tsx": "f2d14ff45ad8a1fed03034e2009eb92e066d56dd71854970268da38c0cb888ee",
    "client/src/pages/admin/ContactsAdmin.tsx": "5a28c0f443c44dfe04642c020954b3d41da7fd5ecdff4a1f1a93a759da0c7f11",
    "client/src/pages/admin/CustomPagesPage.tsx": "d3425ed431f44d3bfb2f49f7ed818c6c0f2dc698cff350979452d69e679c53da",
    "client/src/pages/admin/DigitalDownloadsAdmin.tsx": "d2c989bd9aa7327d858e287f64b352f6ccc502ca2bda4910dad829faea447498",
    "client/src/pages/admin/DigitalDownloadsReportsPage.tsx": "664403d004d0a6eecdb933bde34fefb5bad2032b3d15ace3b08544c15bd77b7e",
    "client/src/pages/admin/DigitalProductEditorPage.tsx": "7f0544e57b0624763e6bc1a870be1f0b5b54532d7e88e7341cace10b89eac7d7",
    "client/src/pages/admin/DigitalProductsPage.tsx": "22614abd16672db6fe2c87de273ce491337dda458135f0189d3bed593e050f99",
    "client/src/pages/admin/DownloadAnalytics.tsx": "6a469513e5b63ff0c77e900c2a24b5ea20fb29a99cfb7e657be97a523e3e3e70",
    "client/src/pages/admin/DownloadLandingPageBuilder.tsx": "940c0d15142b997778598c93595e73790c89f7b696ec04b93b3adeda5e2348eb",
    "client/src/pages/admin/FulfillmentAdmin.tsx": "6dd6241731e4e1dad9640d4caac82d19fc40a521054104f4df0d8f4cc3efd229",
    "client/src/pages/admin/FunnelBuilder.tsx": "ddf99b1619f98497b4c85d0005a3122b11c81201d8cd81a5e041bc3b7da80cce",
    "client/src/pages/admin/FunnelPageEditor.tsx": "63e9005cdcae84b9ebbe8dbfaaec1eb20c7dfb52ef82c3c3e85de27454c9a5f1",
    "client/src/pages/admin/GeneralFormAnalyticsDashboard.tsx": "1a0d8c9b0cace134ec35f15c1563b16c75ce340a9541f93ffea1d555b3e2b1d5",
    "client/src/pages/admin/GeneralFormBuilder.tsx": "308e3dd6b7b3af0119eee9eedce3e739e74ddc38253f0f916ea285c20e3f6549",
    "client/src/pages/admin/LMSAdmin.tsx": "7e56b5eadc0a736292a581205a52c517402cf0c33fde0e431e0db0265a9696d1",
    "client/src/pages/admin/LandingPageBuilder.tsx": "ab1bab223d837ef7986ddebe320835b918c9fdba515da6e09c6b0f606b6cd092",
    "client/src/pages/admin/MediaRepository.tsx": "b36cfdfd3012c37c23ba661ac1db4dd9b13c5d26fc558898c5dea41065b61ae4",
    "client/src/pages/admin/MembershipsAdmin.tsx": "b5a080701b6463472e5c2a230b16f508e4b459bfbd7836057db98c59d5fae7a0",
    "client/src/pages/admin/OrderBumpsAdmin.tsx": "406373efa780c48401d311ff0c582684e65c67d0efe809635328005fbbd535cf",
    "client/src/pages/admin/OrgMergePage.tsx": "c39c25ce99b05d801d61989288e934f4dc415cf8e0dec831441984baa17dea76",
    "client/src/pages/admin/PhysicalProductsAdmin.tsx": "3e706e1754a38115e769a8bb7e70d150cdfa6aca0b425c623faae2dfb8978d4c",
    "client/src/pages/admin/PlatformAdminPage.tsx": "6ef6819d485d22f49c633fbb44e6beffac712994ce555df878e45b29290e70c9",
    "client/src/pages/admin/PrintfulAdmin.tsx": "60429c4a3c569447279803f7429cae07ab69989f58dd19887b2fe3c0614187af",
    "client/src/pages/admin/PrintifyAdmin.tsx": "5724b166ea27b694647aaf909a713e41a5c1c5c616e0e813980d0357895dbe49",
    "client/src/pages/admin/ProductAnalytics.tsx": "3998a4b5c8257b3d3f367c3e75e0fd7fdd39720ead2ffd2285464cc2d5177001",
    "client/src/pages/admin/ProductLandingPageBuilder.tsx": "b475be0c453aaec76b0a430318eab339256c6e6426226bb2a5fdc51651f5cede",
    "client/src/pages/admin/SharingMonitorPage.tsx": "0896d42f0902c059b89b3c2545c4b47a90d27f066db2f79c00297c580b64785a",
    "client/src/pages/admin/SitePageBuilder.tsx": "34c83f3838dfbfda560e5ef477f1c9efb42779861ece57894960d4690b7543bc",
    "client/src/pages/admin/SitePagesAdmin.tsx": "4d0157919151330fcbf3e89f8bd75ced89e95bdcd2a359c491cdaa888ef453da",
    "client/src/pages/admin/TeachAdminPanel.tsx": "4299c15385534b3c1f0c8b41109832e48df1b6a994bdbd343d06de5677105910",
    "client/src/pages/admin/ThinkificImporter.tsx": "8dc12060a6d1829b52d66b8e1a9b8bb30e47c0d6bf6d24779c0062f6ff654726",
    "client/src/pages/admin/UserAnalytics.tsx": "e33ecc3fdd5fd0178e257081a130b9ded517f6dbc2d45da19297abc429531a6d",
    "client/src/pages/admin/WebinarEditorPage.tsx": "1e23f2f05d691a96fb36b683b75340484a9b5f9349a1a3cad8a0c36e05c8c197",
    "client/src/pages/admin/WebinarReportsPage.tsx": "b929e1e903caa56daf6a4b08833a9d164dbb4fd9338610a5717db51671f42cdf",
    "client/src/pages/admin/WebinarsAdmin.tsx": "6f9038f93612ca547fce28eeb7c88818b34a33d8321d6706729ee051c4ff9616",
    "client/src/pages/admin/WebinarsPage.tsx": "a93dea42a5b602eda02f467884165e12e9d17af0f2abc5a8466c9a12ac742247",
    "client/src/pages/admin/WidgetManager.tsx": "c28b7482c71c506ac51184d6208cc977deaa991fbeeec23214f84a8c5c3e7468",
    "client/src/pages/admin/WorkshopsAdmin.tsx": "8617ec42d24a1a2b0a81265d686697aeade0bcceb45d5cd1d24085f541ca3979",
    "client/src/pages/analytics/CustomReportsPage.tsx": "ae403ffaef598c82b691812e7e5355d51ad247f330d130b1a1bcb9ae5b282b7c",
    "client/src/pages/analytics/EngagementAnalyticsPage.tsx": "eff97af668a9097d9b4e59a13a252f98528793eb4f151de849605d8d21f592b4",
    "client/src/pages/analytics/MarketingAnalyticsPage.tsx": "b253db06467f3ffceb68525f9abf50a50dc3395afea92884a6393038c87404ef",
    "client/src/pages/analytics/OrgAnalyticsPage.tsx": "201528bce8bfc6d02545a4cf7273676e47a163195e46eaf94b55e924f2b7eab7",
    "client/src/pages/analytics/RevenueAnalyticsPage.tsx": "ddc1299b04f54e62d82e563083afd6ebc381390825e7ed7c079518433092c2f3",
    "client/src/pages/auth/AccountSetupPage.tsx": "78965e13be32258bbe5342605d93febfbc555447ec86fe5be4a858a59e3992ec",
    "client/src/pages/auth/ForgotPasswordPage.tsx": "3c50a7a02880dbc3f4f1729e2b3d32885d37a18de842be6fac343e37d50a332c",
    "client/src/pages/auth/LoginPage.tsx": "bdb19887a324a2f0f8f83a4a8588eb77b9d21f6d69d0a9f28b0fa0f21bf1b21a",
    "client/src/pages/auth/MagicLinkVerifyPage.tsx": "f40bbfa1501e086b7561f7e7aac44745e37d9910cc7a23375062deddebf1e529",
    "client/src/pages/auth/RegisterPage.tsx": "9b82f56adf54da25457a9e3da599daa5e7f4623cb95fba1c6d787e1d675e51f5",
    "client/src/pages/auth/ResetPasswordPage.tsx": "438317502ed1a483b7e56246b24117ab54cdd7b6904f54cb9422781ec971b30c",
    "client/src/pages/auth/VerifyEmailPage.tsx": "e640249769e52e8b3c2864eae09ed7132c4d0d3a7a6621b357b0a75ff38fab61",
    "client/src/pages/blueprints/BlueprintLandingPage.tsx": "0edb1cb19ee9fb16de61edf157a15a7d58f7dcf9f75e1687af59eb31540581b6",
    "client/src/pages/blueprints/BlueprintMarketplacePage.tsx": "1633e202e06f7fc0f4813bfa2cd2827ebcca82be03e19b3fe5c9d008f12f4d81",
    "client/src/pages/blueprints/BlueprintPurchaseSuccessPage.tsx": "a6c393d70e5d06b184991b1de2324e6352a3c3e01454f2a27495eddb6281160e",
    "client/src/pages/blueprints/BlueprintReferralDashboard.tsx": "605d5d7687e4f189e4e946d5aab5bdf313bd02de06911c96243a4f6b00454340",
    "client/src/pages/blueprints/InstalledBlueprintsPage.tsx": "937261362b835c3ee1957d62400b0e729b6dad8cc44fc64d13f756d980da3db7",
    "client/src/pages/blueprints/ManageBlueprintsPage.tsx": "1e376a4d4e13f16843edbe4d3c39b8ce91997a712c0e52143a01fce9d88a639f",
    "client/src/pages/integrations/ApiPage.tsx": "7ccc74d15d07857fbebee89a992565432744f56ba17f6c0d423e2967125f75f8",
    "client/src/pages/integrations/IntegrationsPage.tsx": "e013967e97d1f3dc412952004c497ba8f4949d5a5ee6938fdd0ea6a3b52bd93a",
    "client/src/pages/integrations/KajabiImportPage.tsx": "7835069c1d77eaf237aff395737cea82a0e3b1b7f1c047a6ee830aac5b75cdb8",
    "client/src/pages/integrations/TeachableImportPage.tsx": "f4a0d019c63038d95e67f7631c78eb2230f24f4e3a6245af5e8c549912b6b341",
    "client/src/pages/integrations/ThinkificImportPage.tsx": "4280bedb5069d859454d862eaeb455446179781d4f7bee89649ed3b0c591a461",
    "client/src/pages/integrations/WebhooksPage.tsx": "4bc8a7e9b053919089a6e9cd24c1e6c04d5cf13f488bab408874d2b421d96525",
    "client/src/pages/lms/BrandingPage.tsx": "f78749cfc346b8095355015d17cf347686a8bd75380e0ba17f16cbc64eec9f76",
    "client/src/pages/lms/BundlesAdmin.tsx": "9468552eabd6050eb0a86e141d0a40a2620fee4f98b2b53947c582f7875a9951",
    "client/src/pages/lms/CertificateSettingsTab.tsx": "ca36f85f5e35de1664e8463dd41a12333b584f01e5ff3e526ca93a48273bd5c7",
    "client/src/pages/lms/CertificateTemplatesAdmin.tsx": "f53e036faec526736cbe48b0dc4928bf9fff687e620a2509ff9c89deb0033c9f",
    "client/src/pages/lms/CheckoutCompletePage.tsx": "5e1c1bea64f09c5700c7ebcb7deb03f9195d254554569d6231d389009ab68571",
    "client/src/pages/lms/CmeManagementPage.tsx": "5eb617b9a0a62b974dcc0217a7e57ce738220f692fefb902ea0f729483dbd653",
    "client/src/pages/lms/CommunityLearnerPage.tsx": "844d0ffb09a6260172db312abacac2ca744f6c04e875d6f13197daa6a6bfb590",
    "client/src/pages/lms/CourseBuilderPage.tsx": "e65076fcc7ecd10fc1032b6e70822f485122854ae74ce9780700870611b4c3fe",
    "client/src/pages/lms/CourseEditorPage.tsx": "83304d16af9d2da849c7efa3f4f44fc1df9425de8e92b1d32f1138316df7842c",
    "client/src/pages/lms/CourseLanding.tsx": "fb2d0911c180996627d9b18b09f0985e07606d4c02159858e6dbf04f332d9573",
    "client/src/pages/lms/CourseOverview.tsx": "4a2ea17be0283341a93a78691f32b7059de220f9601cc6b037d31721fbcfdf11",
    "client/src/pages/lms/CourseOverviewPage.tsx": "113071bbea1ba71f7f1fc47e49d1ebc73b454db2c219a9220271da6644a46970",
    "client/src/pages/lms/CoursePlayer.tsx": "be317714fccf12f49a7f777e538dece15544c03f8cd3d736a94ea4e66ed8109c",
    "client/src/pages/lms/CoursePlayerPage.tsx": "ee73c558432374ca389fae7d59d619b3f24fa4764613c87e2ff98dd6fe893f11",
    "client/src/pages/lms/CourseQuizResultsPage.tsx": "fd00a10a5ade6ff4fc79eef5dfc661f6200e9cd600d9999abcdfd7483c0151a1",
    "client/src/pages/lms/CourseSalesPage.tsx": "ecba532b3293e9f31a837fd707e00db405be7c2244c160a89b2b18ad7a037c69",
    "client/src/pages/lms/CoursesPage.tsx": "538647a1f45b7719f2cd07f64996096e9cc10fdf524ffe9194b807e4d014b124",
    "client/src/pages/lms/DigitalDownloadsAdmin.tsx": "4cb2d0f6c551e52d5ee8985f248a55c9fd525c94e616e09d3b85c32a816fcf17",
    "client/src/pages/lms/DigitalDownloadsAdminPage.tsx": "106d2378f4e864c36b554b8da458746c40972e5e0a18c76eeaa33f1b13bb2fde",
    "client/src/pages/lms/DownloadAnalytics.tsx": "40007e645a73b961274839c5fb7e83c18b0f5f75d145cce4256f7dd831fb133d",
    "client/src/pages/lms/EmailMarketingPage.tsx": "cecfd059225e18524ce99e8f0b785646ef8bd408732b9bc573b63f184b4b1815",
    "client/src/pages/lms/FormAnalyticsPage.tsx": "243b6ed9b950aa7c70955e883df65f329e7f9cc77a28707c063e59a58b49bcc9",
    "client/src/pages/lms/FormBuilderPage.tsx": "052c84185bed42d13cc93d764224c8bcb63656783bb996e23ab7f8e791747ece",
    "client/src/pages/lms/FormResponsesPage.tsx": "5ebbdf6c7670cb38a3a20eb83f8195e1566eae09b16e8bd1d2b418168c922e35",
    "client/src/pages/lms/FormsPage.tsx": "7ce25ddc4c1fe739c7173ce7dae5734074aaa47ca2a636a850421d176ed5725c",
    "client/src/pages/lms/HostedCheckoutPage.tsx": "8d1e53b0e33192cc4b6055fc2f13442bef93b9d0eb8420eb3749a8b0696563f5",
    "client/src/pages/lms/LandingPageBuilder.tsx": "8c80dbf2bea99dcadc7ff6519b91384b76b7adfe78e1b21de9aba061163ba639",
    "client/src/pages/lms/LmsAnalyticsPage.tsx": "3a40640bb288510a13a3ccf34edddb9b93892625ef342ec28362d0acdcdc89aa",
    "client/src/pages/lms/LmsDashboardPage.tsx": "e0062fee5dc28eb84a34db1eed32355b30e77197cca189abb4bc02dbe4e7bc57",
    "client/src/pages/lms/MembersPage.tsx": "c0d0512065f627a6d93d1e1ba8c7ce40bf7baf1a6e2adadd1e8636828b7627db",
    "client/src/pages/lms/MyCertificatesPage.tsx": "7e1095a71eab0dd4bd080405ecbcf936366d0fa82ca65694e9139cd40be10fa5",
    "client/src/pages/lms/MyCoursesPage.tsx": "175d86bfce9f2b9d875be1d555d2375a8ac26bc5d3bccd9b17e09bcc3c0e2873",
    "client/src/pages/lms/OrderBumpsAdmin.tsx": "0f77ee31235d04e263931d7468f55c4e0af2278b7f90f9d6ed1de8e4753adfe0",
    "client/src/pages/lms/OrgLandingPage.tsx": "b6853517223cc591f339a9312a77ba9c561fe5634d1e5b6693406aa16f921766",
    "client/src/pages/lms/OrgLandingPageEditor.tsx": "46541634c9f6aaeb2e732a28fea3242f39dc87501730c488659c07397a9774d0",
    "client/src/pages/lms/PageBuilderPage.tsx": "5ba4cd4a37e457e22f53d80853b7a32b106befec6a812db0bef557b727fd4fbd",
    "client/src/pages/lms/PhysicalProductsAdmin.tsx": "15c3e52d994f9735b5c0d7d16b5c3d6cd8775372275b8abc37579a0e1f3d0b80",
    "client/src/pages/lms/PublicPhysicalProductSalesPage.tsx": "84f909d507d3c7635ff19697ac568d3802f2e7561a8be9c1336b820a6c0fadf1",
    "client/src/pages/lms/QuestionBankPage.tsx": "d53f632fbc7ef6b3371b3f2ea4fd6db51c306dab2b347bc13e1ac09d5ff798b5",
    "client/src/pages/lms/SchoolMyCoursesPage.tsx": "59f56bcf1491eae73fd99a4d40212f34f6d00bd01a0a83499062a920e3bb7bc0",
    "client/src/pages/lms/SchoolPage.tsx": "8e556eec6a795beaa8a7354724c835059d94dda7c5a2ea580ad01027352b487c",
    "client/src/pages/lms/SchoolProfilePage.tsx": "73e903e8fc1ae194a742f6e56200354b52ab35a7b92e4871f0a82245b0a7f329",
    "client/src/pages/lms/StudentLogReportsPage.tsx": "7afe4217b16db23665346d0b3f0fba99ed7ffe87fe9ea1142ebc93342b113c52",
    "client/src/pages/lms/TeachGameHostPage.tsx": "f3236d07a1cceb448c5092e2404fd529bf1c7b6aa9a67fd1430365137e10823a",
    "client/src/pages/lms/TeachGamesPage.tsx": "fb0482a6e1ae28549e2251a3545a694c380c46325d21c4739dad9e0d365230d8",
    "client/src/pages/marketing/AffiliatesPage.tsx": "7df30483cf3b52299d5339c9e13858f9036752c70f8dcf2c13a4dd221545197c",
    "client/src/pages/marketing/EmailCampaignDashboard.tsx": "30a74f00dbcdddbae7be7df6505bc76b6154ea11af01a1d9da3d82e0054d0285",
    "client/src/pages/marketing/EmailCampaignsPage.tsx": "83e3ab860912f3e3ecccbe86dfd06506e422a2a7a1f8c11a9541b484a0cf020f",
    "client/src/pages/marketing/EmailListsTab.tsx": "87c995a7048889a427c5ea7e4478c7349547ee83dbd1722c14b482753bb59aaa",
    "client/src/pages/marketing/EmailWorkflowPage.tsx": "5f02cb2d1b1aaf69cd75ac770c8d13387bc249eef354b44b9b5e52311208985b",
    "client/src/pages/marketing/Funnel360VisualPage.tsx": "a9ef44a686678499a7429b1193cbd82019ff4c702d632732fb4bf63f80de7453",
    "client/src/pages/marketing/FunnelBuilder.tsx": "074b5663df802c0fc304e03a3b18b63e0a17652864b16190980b8b00ec5a659f",
    "client/src/pages/marketing/FunnelBuilderPage.tsx": "90b73d4d4a91a820c9b4eea87aa9bad02c01db8a782e99521f697a60a3279bc6",
    "client/src/pages/marketing/FunnelPageEditor.tsx": "f7e7672c16a83512d903744bc068f8e21faac60db022a024a67f25652781616c",
    "client/src/pages/marketing/FunnelsPage.tsx": "2a1ac8aee4a3dcc07778eef2d53bbb82beb4290639abaa4f12cc0af274c755af",
    "client/src/pages/marketing/NewsletterSubscribe.tsx": "732c16cd732dd3afb6a4b008630e6e28cd08412f739f5a723fb02c4d02a9923b",
    "client/src/pages/marketing/NewsletterSubscribersPage.tsx": "2c14cbcee7c49388155c8436edd400424887de417cdb92335767ef740c4e9f55",
    "client/src/pages/marketing/SocialContentGeneratorPage.tsx": "cbdc439cf394254d1b44d347f5b57965f9fb6e5cf5e52545661fb1ff07c2b008",
    "client/src/pages/marketing/WebsitePage.tsx": "4bf7dfa10b7004c4b4355b90ee7cabea97838d75acffe5c617e9a46abb2f5dfd",
    "client/src/pages/marketing/WidgetsPage.tsx": "b9167bd0cb982c19d2c442ba2553102a25e5c22b81a9e421baee45e23708cf2d",
    "client/src/pages/members/AssignmentsPage.tsx": "879701ec089b754c372caf884d4a680ad50847d1c44ed0fa6f318fc1fb0178ec",
    "client/src/pages/members/DiscussionsPage.tsx": "2df50a3412b7d63ff415420df7b5996faba23de3a641859dea2c6e4b7e5955b4",
    "client/src/pages/members/GroupManagerPortalPage.tsx": "cdc804b11f809f9d9841d329695d010441fa5a86c55996df4f4b1ae0c666bd78",
    "client/src/pages/members/GroupsPage.tsx": "c51a20e658b1ad50ab726f494d99689173042afd6d73f7e2c43488081a627d6f",
    "client/src/pages/members/MemberCertificatesPage.tsx": "79bcaf94b1f990f40dff6b6cc0a92e8271009be81d5cbb50ced25e7375ac6c92",
    "client/src/pages/members/OrganizationAccountsPage.tsx": "6ddff7d6ba62670ffe9adb316fee2d32c4324f6978d84f2b39c27a30ebbf4d1d",
    "client/src/pages/products/BundleEditorPage.tsx": "c4d9b794db08c3eb38c3eab7d574591180f99ef2d476bab8d73d8de43a5567fe",
    "client/src/pages/products/BundlesPage.tsx": "6a05b77cbd8cb64db9ef6726e5d7d8f957ae9ad36f0e752675f21bcf39b0f2a5",
    "client/src/pages/products/CategoriesPage.tsx": "4f4ae3e96b01e128d51b6aa6cffbe2d7e0584a13e0afba5c91415907553ac515",
    "client/src/pages/products/CommunityManagePage.tsx": "9249845ed73245a8b2ba4ff21c3ac4869038b7a6a042185ce813b505da20e456",
    "client/src/pages/products/CommunityPage.tsx": "82624dcbce538623b653d40710899d9f732239a21ff05ae6c8a9a0c9ac977b99",
    "client/src/pages/products/MembershipEditorPage.tsx": "d6868728b4078f23dfea75936d468b8f54067c791a2650e71b3a5a4f201c0b64",
    "client/src/pages/products/MembershipsPage.tsx": "3f531c894c8f971579360656fe112fbcb718d818ddcad52c20b3c16ed46d02d2",
    "client/src/pages/products/WorkshopsPage.tsx": "93da43cd55e1e94437bab673d6662b35dd2c7e90e7aa661a72823d316d0195e9",
    "client/src/pages/profile/BillingPage.tsx": "7062fea8bca4299e3988f3a0f9847205a483b3ae8524ed2c8d593e37a6632484",
    "client/src/pages/profile/ProfilePage.tsx": "a90727d4e1d4746579e3a20fda7bd43823af58eda55e6dae7c0bfd5a454d4971",
    "client/src/pages/sales/CouponsPage.tsx": "0eeb900d90f0edce8eb40be167d3f5cf1db8baa1955f71a1982910150d6ccd05",
    "client/src/pages/sales/GroupOrdersPage.tsx": "6c41e72b96acdd5670809a8ca7e10b183aa022f374c2cc575a75e0afaa2955b7",
    "client/src/pages/sales/InvoicesPage.tsx": "ef55295a7abd3482d3e597225127d696c050bfda26450a972c6b52b243d01579",
    "client/src/pages/sales/OrderBumpEditorPage.tsx": "d60dab735843dc9771a17c3e13da27703d74abdf3f0a6f826ee8adc603458e48",
    "client/src/pages/sales/OrderBumpsPage.tsx": "8aed89c7bcd7bdf3cf96ac5a18fe65af1719a62ba2543457f4104f02a6966219",
    "client/src/pages/sales/OrdersPage.tsx": "b442c1a6f9652f887206b23232deed70cacc7bb4d190c517fd7dc2cbd4c4f69d",
    "client/src/pages/sales/RevenuePartnersPage.tsx": "9806afdc7278f8a01dfa8d915e2699a80955c1f9fc5b553ee2c62e738d3ce826",
    "client/src/pages/sales/SubscriptionsPage.tsx": "03e74ae6925cc5c18c5c74c56f06c25c0a7a84ebce3487be4ab8d4e56c291015",
    "client/src/quiz-creator/components/BranchingEditor.tsx": "87861c5b08f9de83c40820ce84b342217cb4e41bd1c155721fae3463733da58f",
    "client/src/quiz-creator/components/BranchingFlowVisualizer.tsx": "64999372948c677e77664d8d72e3b175065780011a6b543818d84d7136998ea7",
    "client/src/quiz-creator/components/BrandingPanel.tsx": "229426edbd8b12b2a13fcea5de21a50df4d1844ede433539150b02d6b0d90b28",
    "client/src/quiz-creator/components/CloudQuizBrowser.tsx": "df7581dfebb28dd2393bd9dc2fc5d85182e0856d60f33c38bd13c390e4129d6e",
    "client/src/quiz-creator/components/Course360QuestionBankMergeReview.tsx": "b8f1ecffbf04536fbcc38c8c569b5687c6802a56290357f9271910cab632d353",
    "client/src/quiz-creator/components/DndQuizInteractions.tsx": "bdd279899b9bb92facc77c5fd38bf74e6afaa982831d3c9a1541dba9adfbe68c",
    "client/src/quiz-creator/components/EditorToolbar.tsx": "4237fb61f4067b6b318fe71a7aee25d21dca82c372418ffb60331bc24d02c463",
    "client/src/quiz-creator/components/ImageLabelingInteraction.tsx": "6876ad36301a28c4e149a209400b0b88f0c31b208c56483711b7e016fc3809f2",
    "client/src/quiz-creator/components/LicenseManager.tsx": "bee1516dee817db877090462ac0bf5962f2048f078e7cb9e75470d3d8780edc8",
    "client/src/quiz-creator/components/QuestionEditor.tsx": "dbd3e4c0e306b1d98c900009205b99bee1c6b02f5768064a5d19e0fa00c65504",
    "client/src/quiz-creator/components/QuestionList.tsx": "e3f6d18e348f5f8888dead9d2ea2e194f9449e8245b37cb0d1cc384a31c52a86",
    "client/src/quiz-creator/components/QuizAnalyticsPanel.tsx": "177925588ea4ff8ed28e13e2753a4928a670052278b9a42d3b3872f9625dbe9f",
    "client/src/quiz-creator/components/QuizDraftRecoveryRuntime.tsx": "652b33872487f217a1bf55e30f6ca14e01db596748d679a0ae388936edc93e4c",
    "client/src/quiz-creator/components/QuizPreview.tsx": "19d77730122a3ed02dd500f69145d3769007c04b641de8c7345c9de33680dd51",
    "client/src/quiz-creator/components/QuizSettings.tsx": "f3ab55c87f5da38e5dc818103ffdc2b536228dcf50cd47a3af581c2a89f4cac6",
    "client/src/quiz-creator/components/ScormImportDialog.tsx": "7fa51299c0754535068581de32e70ad57e41590fa05bbbe5a4ec4bdb995c806f",
    "client/src/quiz-creator/components/ShareDialog.tsx": "3ccdcdc11b1f9eb055dd1206f02e22a0cf243570211de915c6b92656016f0757",
    "client/src/quiz-creator/components/SlideViewEditor.tsx": "63ad0a603d9ad89c99cea67159bd98eb6382f040d6dac93fdaeccb6f97012af8",
    "client/src/quiz-creator/components/editors/AdvancedEditors.tsx": "21431c0e45b72d21d430d68f9c35146e0774f6815fe4e02db30ce523aefcd03b",
    "client/src/quiz-creator/components/editors/HotspotEditor.tsx": "7491f450c77d417c43b1258ef3a174aa0d7c17a44df929dff77ea4aaca54e43a",
    "client/src/quiz-creator/components/editors/ImageComparisonEditor.tsx": "6ae3f861c0272cdd89f9730425528b309121d1b32eb471b6f9c39911e4488cca",
    "client/src/quiz-creator/components/editors/ImageLabelingEditor.tsx": "24e62729a2e573b47a0d57ff637b757a31a6378d0d3826f75ea5478fd058fbbe",
    "client/src/quiz-creator/components/editors/MatchingEditor.tsx": "d3568e4b36887aa7f54503d732834cfabe5541c4ccb5e92d1c01adf366c73cc0",
    "client/src/quiz-creator/components/editors/McqEditor.tsx": "c7e9dd52b1dfbe5cf99ea42b77a8ee91418c848b8b5fa08fb0c0610bcafe8cd6",
    "client/src/quiz-creator/components/editors/SimpleEditors.tsx": "25a631d8b488b6a307e1e35214f5c99d2fbfbaecdb221b9f85c5847d534704c8",
    "client/src/quiz-creator/lib/course360LaunchPaidToolsLicense.ts": "16ed29032b6a686134bb8a4f5194b9a5bbbeb199fd36caf35d7c2252ab048588",
    "client/src/quiz-creator/lib/ispringImporter.ts": "b67737dd05e2c283675c9ca9602ee448ff4b4f4996d53c0412ceafb3ae446b4c",
    "client/src/quiz-creator/lib/quizDraftJournalRuntime.ts": "3e091008cd79b6e13a9049e1a22fdb5e91999928ca6449535904b470f3c77a67",
    "client/src/quiz-creator/lib/quizFile.ts": "42f4760ec9eb72b049dd67e4dbd4855428764d9a7b47225c144a5d866e99969d",
    "client/src/quiz-creator/lib/scormImporter.ts": "baa56f52ced3c2a684dbe73a6b03bbf689d38b7a0034561da31adb5919e58ad2",
    "client/src/quiz-creator/lib/useQuizCurrentCloudSave.ts": "398f5106d8c256c4fd6c75547d1e7ca6a8dbb4f600cd958287694a902d7241a6",
    "client/src/quiz-creator/store/quizStore.ts": "5f0a60d4b48a9fa9ae260a70223b280bdbd68895181b2eb03e2f5971d2283850",
    "client/src/quiz-creator/types/quiz.ts": "8adb5b88542ba3c9cab9432a70962ebfbe0401037b01d7d9dd9ee7e10b76dfb4",
    "client/src/styles/course360PlatformPalette.css": "459430a3f3b6990183fd375e2b384c889ef7ebcb322f945a0138a110f210919c",
    "components.json": "8be0e54515838be398164884e96319b52bcfcbd52b2e63171d51df4131cfcb03",
    "course360CapabilityRepair.vitest.config.ts": "837d552c9c20956ef662606c1dfb80a9e205697662f8eec385acfc2b6dd07878",
    "course360LaunchLms.vitest.config.ts": "a070b880da74fbf2a0eeaf6ee93826554e56226e3f2705050a4a9a28ca666747",
    "course360LaunchOnboarding.vitest.config.ts": "91d5163d933c9a0573fb237c81a83f5f096d1cc9d7917a06d6df70b57a44601d",
    "course360LaunchOnboardingRelated.vitest.config.ts": "90340ae297c27bd8d6260e4c3c0edfe4ee0ab02c76e269332cd50935f207232c",
    "course360LaunchOwner.vitest.config.ts": "38a556b53136d769cd834431e260de89be1e9980549c62d1692785e0b2c55500",
    "course360LaunchPaidTools.vitest.config.ts": "d17eb08a81bf6d5f1e35a704eb10ef58e248cd6d688fdac0422918b39f658c84",
    "course360LaunchPaidToolsRelated.vitest.config.ts": "a746ea54995eac45c2997d4721587b75d1116827d5fb0d46f7f95bc0efe04d9f",
    "course360LaunchReadiness.vitest.config.ts": "78203234ccb1653e265255d65b76e8bbb4437a26a279b2a035f1b4f11b94eaf2",
    "course360LaunchRepair.vitest.config.ts": "e96ac888ce5b23e692fb586f570653d970914bd05ed8136e312cd7a13970a4bc",
    "course360LaunchSchoolCommerce.vitest.config.ts": "be10c9abe79a6f1effbf72d3bd19cdb45012c4c7106de6896209d058351f6cf9",
    "course360LaunchTenant.vitest.config.ts": "2e24723fee11fd43050bc915e2e74f8a995c54409543210965ab008451f7bd19",
    "docs/MANUS_TO_RAILWAY.md": "631aae0d3336af1feef859e8510d4caf90801686c8f4a1849aeb3dbd74066a0f",
    "docs/blueprint-architecture.md": "dae642c241c49c1c76d4e35bb3e8263142adb0c1dc003f4c77030b20a5ef238b",
    "docs/bundle-router-schema-audit.md": "8772d6bc77f69892096b8e7ab50b11985b6bb079887cdf8292c1518c95e45611",
    "docs/cohort_learner_entrypoint_matrix_2026-08-29.md": "0d21a544e9fd593f964ae00622059daffd1c6ad6d1193624a4a2ff3a009a6a54",
    "docs/course-player-delivery-visual-verification.md": "c10ce4790b7101ccfdded11dc4d63c402ea3c8ec028ad8a38558bb3af8db5e28",
    "docs/course360-capability-repair-status-2026-11-25.md": "91c8fcbac87a91dd8163c68a4c7f89d770d0f3cf9c946c9e78bea64ed8d4b62c",
    "docs/course360-homepage-visual-verification.md": "f5d777eb0c15f2503942606a89b2a23dceba0d02a8c23bf63f00709b841ff1bf",
    "docs/course360-launch-continuation-status-2026-11-28.md": "357f82bda70bd63d2c1768dd9cc9b94ace8b3a6814ea20fa6ac156f564725c72",
    "docs/course360-launch-corrective-status-2026-11-28.md": "3950a70f3f1635ff751215700dc668c1a088868a708c9f4f9c172c0a14a91812",
    "docs/course360-launch-operations-2026-11-28.md": "4b4ef12f90c0d698f7117cfc275b67b4d0f743fdd2742a0b3b551730f764c125",
    "docs/course360-launch-repair-status-2026-11-28.md": "e3330822fbc0d6e078826775ed0f935ffcce907ca01736abe418d724fe16cb93",
    "docs/course360-launch-review-corrections-status-2026-11-28.md": "a1d2d24131bb42f91a145452ddeb365c5d7b04525b31ba5da04ac8095f28ce29",
    "docs/course360-marketing-package-capability-status-2026-11-25.md": "25637322f3d3f05f3e997cdaaf15f15eb1a63452cbee0ea9997aadd53c33e2b4",
    "docs/course360-quiz-creator-branding-audit.md": "8c207a7fa08aea2f9b90f0aa91926d124b51861bd86d125bc6ad8ec9107d4b9b",
    "docs/course360-rebrand-validation.md": "4883a2f6d948e6dc91fc4388d80447630e6e8be097304e6acbd24a4d2d352df2",
    "docs/course360-vs-gohighlevel-feature-gap-plan.md": "05d53231cc1226587e670479995bf6095fdc9bff07976527445ff4af98a0e8fb",
    "docs/gohighlevel-source-notes-2026-10.md": "6450db26cb9c10a9b97b9b736ef479b4cf61e906b422b128ef6356cd6e0eef73",
    "docs/media-access-grant-schema-audit.md": "9f73b37f7f627bda75753fe9bfd756d62e38d11e0826411853635d5cf78c4832",
    "docs/media-delivery-audit.md": "0fe588bc001334dfef2faa06c3def89d44c06b5213c81717e9d79169e28ae34f",
    "docs/media-folder-schema-audit.md": "9ed4aca751e016058b7f0aca97cad005190d488b924b324fca3d9bf127930c42",
    "docs/native-physical-checkout-verification.md": "c26fdf98eff4bc35047527d9cd76d031f1d8b0060af3a854bdf119aaa8456c5e",
    "docs/product-requirements.md": "f77dfa9b1f5517f22b20bfb28c748cde07c6f4d493b9452550529232d7a9459f",
    "docs/social-generator-visual-verification.md": "84a4ff235c954aa54cf8f73a4984053f23a8f8af5c12a8cf5152c2a7fbd0bef0",
    "docs/source-branding-compatibility-audit.md": "5de4703f5e3d3685a2fc1f30c7edc8beba214c8522d36e7335b32329b4bab611",
    "docs/starter-trial-eligibility-migration.md": "958d9b5126ed3e45d75a72e5a4d58a653e7f0d7b82770b52c17ffcb855f09842",
    "docs/ua_latest_sync_inventory.md": "55a312ee0c8c4e8250859cac511e9184816d5998e79f885ac534afa8a7826112",
    "docs/ultrasound-app-last-week-port-audit.md": "ebd96623ecf3f65fad1f6cb21199eb901b4dff8948b97a4ad501eacddf3981f7",
    "docs/ultrasound-sync-audit/courses.md": "0b1fa5771a97d0eb81abe07f698f0359d09d05099d689156b6400d593f17f263",
    "docs/ultrasound-sync-audit/email-campaigns.md": "d68d4daa2dc22a6538d7ff9aa4ac6d1d71226a9c81924a5c8b23a9707b57475e",
    "docs/ultrasound-sync-audit/funnel-router-compatibility.md": "045beb50318237581c2c7b8a475bae73ff735d345e518e8ea14e91981be52b7c",
    "docs/ultrasound-sync-audit/landing-pages.md": "0bbcfeb51c2b76cb176227d0f4e42b6e880bb04c712bb5353ac34f0c35206f97",
    "docs/ultrasound-sync-audit/products.md": "0debdbf9dd2d9c0ebd6581791c1fa96a75d41c4684809d8f244ffb9c452c5ff8",
    "docs/upstream_lms_quiz_port_inventory_2026-08-29.md": "ddf74754e16d92a88b7ef52bfe73aec08afff1302c9c6437d815bfc98199e8e1",
    "docs/upstream_ultrasound_review_2026-08-15.md": "1fb3dd69fdfdb4d4851d6b5625816e3e29526dbdc3c364e0894bb2f92a093f8e",
    "docs/workshop-router-schema-audit.md": "3ac303eaac1a0f6be57f47ac5bd0ef39551c187994b6d79c075435237a0384ec",
    "drizzle.config.ts": "9610673b3fe7b6b950a8e7e54cb1e91f9dd25f87d7ae6a41d2f6ada957065d01",
    "drizzle/0000_abandoned_iron_man.sql": "0b71aa88e25a25a84d8f5d7b1d6e5d28aac368c093840cf4e07c115e5982f388",
    "drizzle/0000_dashing_stryfe.sql": "f3ca06e36bf8361a6aa20a727ca6a8f5df641ba2b4426d2f0b71f66711aaf104",
    "drizzle/0000_quiet_leech.sql": "db2c6e16634c9c7253a38ebedd4f5b641539f1f2ed3c2d706c46b51a0177ff77",
    "drizzle/0000_striped_frog_thor.sql": "814a08e40d7fc2bcfd458759d18319198ca8ae394f2fa15617a78678e9c9c93b",
    "drizzle/0000_supreme_karen_page.sql": "50c425a2a53ff9515278aec27065f495801e19da84d2a4dec21e008f81decf82",
    "drizzle/0000_unusual_captain_midlands.sql": "a7e26835a45472228dcdde34b6e847a5f92d952366270f8498bccde6234c31dc",
    "drizzle/0000_violet_red_shift.sql": "d666797a4c38098410a95b504899e782964832bfb5328e763bcda1c09fb557d7",
    "drizzle/0001_dark_thunderbolt_ross.sql": "c73eabcb1c7dc3dc68ecf1bffba22f9cb495fcf47140e7545154a399c0cfc241",
    "drizzle/0001_goofy_storm.sql": "165413c4e30f5e4534b02e6c86d210e11d81e6febfbbee8dd3411da3703b2f37",
    "drizzle/0001_keen_rick_jones.sql": "ef50257d030d995398ba34bbf2c16ffba7bd578a90bd355dcef7c0a6006936e6",
    "drizzle/0001_mysterious_nomad.sql": "36280bacf7db03f62250e2e110421602badb6028250e789fb654eef0ffaffa3f",
    "drizzle/0001_nosy_fixer.sql": "46a658eb87016c4955133d76d10fb37dac7ee983f11781cb984906ba28902336",
    "drizzle/0001_sticky_roughhouse.sql": "f4874957484efc9cdf40fe06c5a76d1829768c34d37a0a773a129b4b2532c3b2",
    "drizzle/0002_bouncy_smiling_tiger.sql": "797322a702d51465c06ba4db30a7af8d4682ed52475994db68c09d2fac57843d",
    "drizzle/0002_kind_blur.sql": "e3605744b26f346ca74ccf5d2194f8dfdb6fc8734552912e75140daa58d1a6c9",
    "drizzle/0002_lyrical_jackal.sql": "16de25605f4d5f8535a484d3d5cb7bd78fa02ed5588fc5e3a7b614bcd7b10b85",
    "drizzle/0002_medical_bloodscream.sql": "cefcfd46eec0785da996bb26cccdf85dbabfacd9e2604c56f81e2652baf23016",
    "drizzle/0002_shiny_doctor_strange.sql": "02b4ce2bc60face4dd174b33e8fae67eedaed0f2de36ed5bce73b6ca438c9c25",
    "drizzle/0003_broad_nova.sql": "5224a6e6adf3ad34626ae4298c41f73dd400add1970c62f7087b1e2adf87faa3",
    "drizzle/0003_fair_eddie_brock.sql": "96569a79e8b62500618426568f0f8069329840c485c4754fa5b487566969b8f1",
    "drizzle/0003_melted_metal_master.sql": "3d533fa29ab76b7b19d4111055cb2902c639060450dc9c30d21b52eb39ad6f49",
    "drizzle/0003_romantic_gorgon.sql": "f7d83dd84261f18118579dd28390314cbc8c708e66d3e5222790a246c550d4e8",
    "drizzle/0004_great_blackheart.sql": "2825c3b5f70cad48996003d90dcfccba21d51baba48dd04cf53e00b9514ecfd5",
    "drizzle/0004_odd_vengeance.sql": "a2710036639699698447f3e02bbb9f4778c62eadd2ba28d940bf779a9027aee3",
    "drizzle/0004_regular_morgan_stark.sql": "5ee23ca0f2dd4049d59293232de0eb8fe2fd85768742a67ddeafd6ad2b9de303",
    "drizzle/0004_same_the_renegades.sql": "06d3d407b1ae3873d12d3a63c7f4ebb252fcf7aebbfc67534d1864a05dc06c29",
    "drizzle/0004_spicy_santa_claus.sql": "e2fbe1977e5d5be0f39c66be75e9b2f8ecf9d4f006e305d9dbed24d976bae6da",
    "drizzle/0004_stale_mephistopheles.sql": "b18c534090208348e6645a1b876b1f577363c18a0ca583d83adc1accefbca38a",
    "drizzle/0005_chemical_shape.sql": "8055d88302b7c62d6b1958f1a524c85b6eccf869165b9c96a4261eb608047409",
    "drizzle/0005_damp_lilith.sql": "4ec8fa48928846c25e685ed6c821e8fa1cf1f119ffe134e96fda83a45d812c75",
    "drizzle/0005_groovy_mordo.sql": "3c4652cd695c58d305637c7901ec61d3123eaf4e944cc65cb5815b27df121e41",
    "drizzle/0005_normal_shadow_king.sql": "a5a9d2a10c8c516a8a9e5fc49569e50870b59256fa098461464784330336cb44",
    "drizzle/0005_tan_sue_storm.sql": "7c3c6e6df2594d58e096a05d639aa49a7bc0a56c153de73d6afeb2d99b74ac88",
    "drizzle/0006_fantastic_moira_mactaggert.sql": "7d8d082c3e46b97a1c268b975218bfb447056f7d00163215fd5a8c5cbb824d74",
    "drizzle/0006_fine_psynapse.sql": "8bb13f3bf997f0990facdfefbfbabdaef61c4546a86de6e8db10e3cd420b770a",
    "drizzle/0006_friendly_hitman.sql": "62e8473f78cd83345d7c24d4feb60e1421e15aa119971711dcb4266dfe037fd3",
    "drizzle/0006_gigantic_ezekiel.sql": "233011269a3b815cee15d78a57fae56eececddd648b7e6be9c9a797ae115ff92",
    "drizzle/0006_windy_talkback.sql": "ad822b16ca2608a918762925515d720291fdd29cdf56b20a3d0736e9ba520b14",
    "drizzle/0007_many_ronan.sql": "ffe27ed0a450f683d3b48d17521447f5efb568b54cf73ea17fabe70ba6c081e4",
    "drizzle/0007_marvelous_the_hood.sql": "72be07c2c955b847af800c3520913c5240825a4dfff3d096aa0e23bee83d0665",
    "drizzle/0007_misty_blade.sql": "adfdb2e9398b6fe4b1c5005416c83d997efd8d7d1839a3d54ea8a8ad872e08f7",
    "drizzle/0007_organic_puck.sql": "9a401966326126a9f115e97f648280279ed881fe556ffbc27a2465083fa84492",
    "drizzle/0007_wide_nova.sql": "050f443394924e5236bf9fc6f870128121d1134e6f8c343a8af970149fc87e2a",
    "drizzle/0008_outstanding_virginia_dare.sql": "d2302a18382f7619bc44486e358f59034850ffb53753904ebcbef98811f9ac0b",
    "drizzle/0008_talented_nicolaos.sql": "4a8764f8db3e21c5c815e50df11516c737c11e0daa23dedc46d4fae3ff7508ef",
    "drizzle/0008_uneven_cassandra_nova.sql": "934b51bb1a08506c9095a8563c0a42e64ef662ea2f8d7c9b2c5ce7436e15c5ae",
    "drizzle/0008_wise_malcolm_colcord.sql": "bff94c4bd203dabad2b4a3dfe9a1435fb48139e5fa2070043482856efcf9b67c",
    "drizzle/0009_abandoned_kree.sql": "1a2249b1a5bac40135bc7d33096051df4ef5cc5f497f7501815a2c546864b8d2",
    "drizzle/0009_flaky_scalphunter.sql": "674e99fcff8d8431342aec9e70dbf43ec1268b1d9bbf49a3b42cdc29f634f0b7",
    "drizzle/0009_living_newton_destine.sql": "e4304b72e66ae153291a50d15e31124ee62e32a42a6cd8c1c66c482bbbd51478",
    "drizzle/0009_wide_hitman.sql": "e9a9344a40b3c44119b176e4b37b31b6cf0fe5ced5fdd0e3c61bec79899e0e5f",
    "drizzle/0010_cloudy_the_leader.sql": "c9f70a143390e157971d2336b0879059bb8828af76845d20ea971f2ce7c7dc95",
    "drizzle/0010_flowery_doorman.sql": "989aae40b239493ae519da676f321261fb618a1745d8cad94bf48810504c9c28",
    "drizzle/0010_parallel_millenium_guard.sql": "7efe61f063684e96cd0cc9c7c115c5ea304a3d5d7936a6bd6f606de0c434fae8",
    "drizzle/0010_wonderful_liz_osborn.sql": "ea646d5b10b90f06926d60d423db55aa7740ba8b1ab60a2f0f78af3ff83e0a6d",
    "drizzle/0011_brown_plazm.sql": "88a907bb6c829ad2ff4513b284b2154896ea8a8bc4deb4ea347fff2a60839294",
    "drizzle/0011_faithful_orphan.sql": "da684a72230a2c0d0d0a64029cbbf907da6cc04fc1911195774c372e5ed103ca",
    "drizzle/0011_sour_shocker.sql": "62c62794fd109229eebedd6f0a264b72cefbdca1ba2b51c4767fd1c3e58b30ee",
    "drizzle/0011_stale_invaders.sql": "fdd7091eaf151466e03afde1cee3e11ba4775ed918fa95cdcc7343c277e61594",
    "drizzle/0012_elite_boomer.sql": "97ce69804e106b006f5eedfb7fdfcdc144d75e764135631e1f55739701b6afdb",
    "drizzle/0012_slimy_virginia_dare.sql": "b4a532cef55f4c088454c30bc35ad4fcd495c5a2c1f5d23e8f0a49650a27e4dc",
    "drizzle/0012_striped_sersi.sql": "579b5e035c4d4227468d39573351bfdc206ccc6c6ba9019074874a2d6e255df3",
    "drizzle/0013_curious_silver_fox.sql": "a14e1d6f7f2269e65f7473c181ea0ec783aa60ca37c71c315fc80ea4d5d629a7",
    "drizzle/0013_fantastic_mad_thinker.sql": "0fd39a48418dafda2789ccd4bd2a986bdd06bf2e4c3f4f0a95c6b03604ef2188",
    "drizzle/0013_tired_butterfly.sql": "496a9354e47e8a64f943ffb44c3a420c4d8364e6789b29040512300c9355f689",
    "drizzle/0014_needy_omega_flight.sql": "b3059eef9ada49c92f24f17c681c1492e65580cf4ceb57c0e3b3fbe47b851110",
    "drizzle/0014_pale_medusa.sql": "841720d07c5ea06678260727455c3c66a17ab4e91e5e7c96fe0329ce34f71870",
    "drizzle/0015_strong_dark_phoenix.sql": "20be8b257aec639712a630234ca05c050e6ace21a0208ff76e15b31c58ec6725",
    "drizzle/0015_wise_iron_fist.sql": "6f94e2b2812604b5a36ade55c2773075dab4a897d1856280dd8f9fedad4bf4eb",
    "drizzle/0016_low_apocalypse.sql": "549183bf5cac9a39ceaf119290ca9eca32403a13cd580fbd422e93fdb565ffcd",
    "drizzle/0016_whole_wallflower.sql": "575d3733ec16703af377db881843b80244be458759cf503cbe4ec6b7a29b7b70",
    "drizzle/0017_careful_captain_america.sql": "19985893d272fa01d101c9e60e88bd00027cf27d8c2622f5ec64a70ae790da6f",
    "drizzle/0018_lucky_preak.sql": "a4fbd0da07a279fe58cb278b5a283024d8f56a7ea4460ac1542de5c223db4bba",
    "drizzle/0019_natural_wong.sql": "a00db16b9b4c1f7352d655dadd148f0340947840db6f4d8c47de86e9854393e0",
    "drizzle/0020_neat_bloodstrike.sql": "607503c7da9f5f4e4ea09a48a31359937a6f56dc85abfbb4319b378dd99182cc",
    "drizzle/0021_giant_blob.sql": "3b8bf445904052dfaa9a5bc83fc58de30ad297cfa05f3677f75816a651bbc8bb",
    "drizzle/0022_soft_spiral.sql": "ecb4c2bf01c33442e890b6578fbbd57e4e1b4640de17ed80b93cda6a65380c67",
    "drizzle/0023_bouncy_infant_terrible.sql": "45202502a472f8129a10cc30fd7a531475c69f797346d56a75e5689ad7980be1",
    "drizzle/0024_amused_tomorrow_man.sql": "202aeb34a2a8619048ddd8a70777c2aa3da882d14a0d389591761830ba2cb6ea",
    "drizzle/0025_amazing_mattie_franklin.sql": "f87624752f8b5af1ae343adda55e000bd288e22a7a53c837edbd3ac004264be7",
    "drizzle/0026_fantastic_wendigo.sql": "91b08eb931ee97ba81f0ce713e68d4c121644f168037cd4fa1d1521aa9167748",
    "drizzle/0027_busy_living_lightning.sql": "e95738b481550e73701f5fe92fa603af082f341371864b1d365139f5bb5a038d",
    "drizzle/0028_chilly_tenebrous.sql": "9bbb8ec198238252ecc98131ff302e4dfac3417881882a8f67810a4cf550a839",
    "drizzle/0029_plain_sally_floyd.sql": "649265e6b7e7d80d82f95e79250aeedea6d81d6e3ca4365f592164b407a59eae",
    "drizzle/0030_legal_sentinel.sql": "4b29f8a477abdece9ab89a123af87fd9a4dcc28e7e20a033bf6638f11a087fb4",
    "drizzle/0031_acoustic_starhawk.sql": "3dd8f3a244314b5f9042791dfd43d4f202a7c69dfbdd9a270bdfb07c46175e15",
    "drizzle/0032_confused_bloodaxe.sql": "c6905eea8bc98801e0e8ecfe7074ed20dab710cf265152bc650efb4f03ba2b23",
    "drizzle/0033_cooing_star_brand.sql": "fcdc2fcd1cb91c66e790778c4af446dd51a0c8b524df6dd59b72dcde2f27f07f",
    "drizzle/0034_curious_union_jack.sql": "a8badbb0a2fea5fbe943401b39502cde5662bb3b44ea57d67232359e495ff5e4",
    "drizzle/0035_open_blackheart.sql": "ba963ea36240fed6d8f7ff437c1b50080beb2eb0076e53231b5c1712cbbd67da",
    "drizzle/0036_shiny_cloak.sql": "1433d9ba4830a809a4021c938eef1cc8f7aa0fdc8d431652f2a19db2b4eb9213",
    "drizzle/0037_fixed_morph.sql": "d1643de12ba5f903b6930dd2702b855dd2746eca590021fd511a16bccf7f83e2",
    "drizzle/0038_special_titania.sql": "9acaa67d381ffcc783e4fa5bafc095e9bfc332c5d7c51ad0880293bd647eb750",
    "drizzle/0039_stale_clint_barton.sql": "3cd5d41e9fc6e863e05da91d4582b194bd3fe8a7369abd62d8cb5bb043680f59",
    "drizzle/0040_careless_molten_man.sql": "995e0dfc1270f41349a9268ca1568b469f8f682f6725446231305d7659053776",
    "drizzle/0041_thankful_stepford_cuckoos.sql": "7a53c2306f291e88ca459118a5f82332941e73dad6b9f3809616565c9319485e",
    "drizzle/0042_mixed_ghost_rider.sql": "34000910679d13b4f7874bada8dd72754d61d88ffc1452a42a6afc7cd7d186fe",
    "drizzle/0043_nasty_champions.sql": "4c4859b1b73cd7daca60f9abddeeedc59cdb9b2c22f328b370cda1034ab48673",
    "drizzle/0044_silky_meggan.sql": "f542bd56f5a58034e1358cd291ea2c04e58d956d7a24877d83db664be8299e6c",
    "drizzle/0045_late_vector.sql": "7317359e27e78746b9513b3d404cf13ad1dc2fee25129472a2cfd632dfd9b10a",
    "drizzle/0046_mixed_zaran.sql": "17b0d581d36b7818e0db34180ed920e29a2d641a7ec06aa60137674dc6ac65b2",
    "drizzle/0047_hard_madrox.sql": "045f5fe22e1cba3ffae1f2d9e80e5af6ed9ba2717059cf1636a41931e65d3129",
    "drizzle/0048_happy_korvac.sql": "54ce8af8eac74acdad288ea16dfaf9361f088ad19b3a68a792606c9e82defaea",
    "drizzle/0049_vengeful_jack_murdock.sql": "833051eebe6de2ace6720734daf1a79592c2aeb39decfda5c528f12ae75e15a2",
    "drizzle/0050_daily_mentor.sql": "3d6bd62e950ee2f8c64d417cacdd6918e185a1d7c4ea9f6ea0a8d3485ed2c480",
    "drizzle/0051_loud_skaar.sql": "e4e00f68d99a6f8b9d98bc343a964d4d915fbbc06d5e76fa9ab5644d3a626711",
    "drizzle/0052_blushing_cerise.sql": "ba159499bbfb994acd09e03aa2866ee9d8a23cb3b7a0fdab5b6d56c403a374b7",
    "drizzle/0053_zippy_zombie.sql": "cad3c4aff84c072b913a0c1969b94936467f6a9dc8e38b0d84ac9ddc967656c0",
    "drizzle/0054_serious_shinko_yamashiro.sql": "0b24865f364272ee3e8f5db8961675b31cec25ec49fac61e03de31e56193819f",
    "drizzle/0055_tough_greymalkin.sql": "5314831a15bd5c780de9ea54aab5e5793dbd3be06dca1f9a00885c22da70e784",
    "drizzle/0056_confused_naoko.sql": "96a59e84aac9bcbcd74ea7834857c331a594707f34ffdcb41389845548e60a90",
    "drizzle/0057_fresh_shard.sql": "ae8d9a1da63a59ed68806fcaccc121cee135e0c578b83d913af36d035e941a41",
    "drizzle/0058_app_access_restructure.sql": "35db39e05cbb5d053f9e729aa4cdd3eded176c8dbc7cb2578b0d3b423a6859cb",
    "drizzle/0058_harsh_mystique.sql": "6cea3d04eb4d17640ba2a8dced007841ec398b2e2b04a3d324da45fd9a6cb3f7",
    "drizzle/0059_nasty_mole_man.sql": "99e43225bd864c6b523b27ffa7e039ca8fe88d1ea92318d390887dbbd44cb380",
    "drizzle/0060_dear_donald_blake.sql": "6bcf38721777721fb388da8867e946535b47637edcb8e0d8b1d54d6c82af478c",
    "drizzle/0061_careless_the_stranger.sql": "caf2059d58f7de0ff0aa008941ce395bf244c6411040124152751dbc924ed0f3",
    "drizzle/0062_adorable_natasha_romanoff.sql": "558acf4914405bcbbc09ac931bded36dcde388cba3e733fb3949602d7496985c",
    "drizzle/0063_abandoned_champions.sql": "0c9d8568bb4981f37881fa4a96e94611dc8ab322b183a4a4e55243ae3832e9b4",
    "drizzle/0064_slippery_leader.sql": "3da2f7b27c3da00dd646d5c8a5888af47eb74e80d59869f4957779417c901550",
    "drizzle/0065_optimal_cloak.sql": "655a0f35819a86d3d134a702e7a39b974ee67f30370189e948f6de6cd6f680fd",
    "drizzle/0066_wealthy_legion.sql": "656b33122a922f55b983a6c71665f8ba45792ca05d2dd0b6f0cef20282564e4f",
    "drizzle/0067_lumpy_random.sql": "4053735021cc795aff76729d5382cc5ab68ba73ce19a0c796555565c46061a5d",
    "drizzle/0068_fancy_guardsmen.sql": "ae63a1e6ec537344ad4e964bf08555492b0afdc1efe96cbbbd2471ea15a26612",
    "drizzle/0069_thin_stranger.sql": "d20ff61f0a4af5091dc1d535bf1c61677a063d85fce79ea7be812e1123dddc61",
    "drizzle/0070_violet_marvel_apes.sql": "2a54f1fe9c13b17551c040edf9d545e7c6ded028ea8a0a882f51cbe11e0cdfeb",
    "drizzle/0071_fair_madripoor.sql": "d8d15ed78dd6379f5e84216e737757dec7d033d0ce5b0ee4483fcae4ba7e8103",
    "drizzle/0072_vengeful_night_nurse.sql": "753fb8824365eec8770e6242892b29d85b1893552ca32ba76e8dadf1acd2173d",
    "drizzle/0073_absurd_mac_gargan.sql": "048eb133a9e4aa5769f927d9690274023ccfbda1d4f216736bc1faf8f02f4582",
    "drizzle/0074_normal_black_bolt.sql": "a9bef1c655fb068d47adfe979145babcf8ef9e3aee7a3f05cc6282061e995ed2",
    "drizzle/0075_order_bumps_visibility.sql": "c3ac4e1ce0410aeeed0c4caf876230b5b1f0b2126a4cad28ed4bfaecf4785e04",
    "drizzle/0076_quiz_builder.sql": "b4fa743f4d7a12493a4f5fd5a02fb887589818b61613510942267848b705f941",
    "drizzle/0077_quiz_attempt_compatibility.sql": "6c3364f49689655d5cf4550191e07c0e8ac02c08d6da9c8f9d6775dbca653ee7",
    "drizzle/0078_quiz_metadata_compatibility.sql": "d2c759221870de565a31bcdf599fc1239b4d74eddf9eba163ceaccdbfd49cc82",
    "drizzle/0079_question_bank_org_scope.sql": "ff115da9e4d01aa1b1bc9288eb8ee71b2004094b137ebad2df4ab3fa6e1f22f0",
    "drizzle/0080_question_bank_tag_org_uniqueness.sql": "78178d9fc5557f13c0e47d19ec498359ff44329ff4790202628502764d0b8fbd",
    "drizzle/0081_question_bank_folder_quiz_creator_share.sql": "0a7a3d1c3570e7f4d606ad670c2cce1b6a0d72248dadda02ef04c79194588715",
    "drizzle/0082_quiz_bank_canonical_sync.sql": "c96287a1b77b534e85e5fd5dc4c7c69b7e5118cf89ac491254da14f990817086",
    "drizzle/0083_email_campaign_org_scope.sql": "c64c7bb5d486aee83e1071b7d28a669a12d9c3efb2329bc2883221b880ccb857",
    "drizzle/0084_accreditation_form_template_teachific_domain_default.sql": "d0392d04b9b90fd84fcb3913a49bffa88dda0c325a0518063a77d9dd52f629d3",
    "drizzle/0085_media_repository_contract_reconciliation.sql": "4ed6bd8f9aba6e3de1eeb36d8024a4be9762e8943cf5fdaf26342545e5e242a5",
    "drizzle/0086_coupon_targeting.sql": "26d93263fde5ba51ea134e4e4562ef627f553e191aa1308cebbf465677b6693b",
    "drizzle/0087_coupon_redemptions.sql": "bc1ac9b3031e4ff0c5e087b50c392ed9987b840237933e37bc4aae8a0e168870",
    "drizzle/0088_inline_cme_survey_responses.sql": "e9b423747083be390de2a2ac5202ab0be319bcc594fab2bc1f8028539ba90172",
    "drizzle/0089_org_scoped_lesson_templates.sql": "a343605fce7becdf95028c52adfcf1b7816c170aac8e592f21d5c1c9684286b4",
    "drizzle/0090_quiz_mock_exam_entitlement.sql": "4c2b4dfa4050fff99bc948b730babc9eb186125c12c283de64a426269747fef9",
    "drizzle/0091_quiz_widget_launches.sql": "6ba89497a161f6d2afb76ee955f2504ddf1aeddb4f549852b14806ad7188fe43",
    "drizzle/0092_contacts_domain.sql": "31708058ae0765e3f0276ca3a27037ba3237f81b1ee7d5e9d26f65f756f4a572",
    "drizzle/0093_lesson_flashcard_question_bank.sql": "4c45bd6558c81bf9dab677c6f3dce8c14982f034f561bf66236074d87f4a62d9",
    "drizzle/0094_active_question_bank_flashcards.sql": "c5a0ac4872362a137779157771bbde5d29679c9d608f5e8521270ec8c0621703",
    "drizzle/0095_lms_course_progress_display.sql": "816f7c1453b38c167dc5ef959b6f02023e8eb5169ba2f3c6be4b8577edf7625d",
    "drizzle/0096_email_automations.sql": "a1b111e2a8ca943e46b6635127713b0d546dbf71a41ea8ae753e8aa9880c51b7",
    "drizzle/0097_platform_managed_email_workflows.sql": "e8cf7ef512abcee4721820831ddf091945e91a73eeb472fc43b5815e54d02da7",
    "drizzle/0098_platform_wide_email_workflows.sql": "402e7d15a044453be9504329a717acdd3152d1db1ccf4a7173fe9d92521f0914",
    "drizzle/0099_lms_course_lesson_icons.sql": "286e8acb89a16ddbe7f6c8df45f261437a349e8cb1455fae26f2c3c0bc13d3a6",
    "drizzle/0100_member_activity_event_scope_indexes.sql": "c04a8150d27706a0ba5d3a231fbd5fb3916ee6be861bc091cf9996fc83b4859b",
    "drizzle/0101_course360_canonical_platform_domain.sql": "8f65c506a6a441a79244a41f6deb333bcb9ab39127c9e0e787e49d7f76293ca2",
    "drizzle/0102_lms_course_org_theme_inheritance.sql": "2df947228aae35148d2e5b0887de78e8df3f4e73b44a81b973e796164726787b",
    "drizzle/0103_lms_certificate_platform_attribution.sql": "4b5272443280079fc38dd53e6902ea7db4e1ed9c33dc581632c9c11deb1f9e64",
    "drizzle/0104_legacy_group_invite_scope.sql": "91cac4b689d00293cda84ce4f033d9fbcdae2436113f83ffb9c397dbf0a28cc1",
    "drizzle/0105_platform_trial_signup_fulfillment.sql": "2ff1a01684f55a550db3f8afbcfca807749b04c6cc6ed053cba928a727af1fc3",
    "drizzle/0106_org_subscription_trial_dates.sql": "1fbe662dbd75ab2d7c4bda301e312c64d96efb8bd67e8729bf3e3cfedcf74281",
    "drizzle/0107_course360_checkout_funnel_ledgers.sql": "a5bdbbddcf96ba80e27db3d6ccb23728519787eb0f342b5597a4b3702f009388",
    "drizzle/0108_course360_school_lifecycle_templates.sql": "c7d8ca0952b8c086540bcbae19da30a610b64a719fd3034b1c5846141d5ac250",
    "drizzle/0109_course360_platform_payment_ledgers.sql": "26315606dcc381697c0a4fc8f8089d4f5d3662b69f115d538311559edd399fa6",
    "drizzle/0110_course360_launch_auth.sql": "aedd3086e460e51e16ac5c86c13fd3d6ca582682919a5c9d9cf333faedfcdced",
    "drizzle/0111_course360_launch_quiz_file_keys.sql": "3ebfa3d095328f92978fc2b2805c729f39342fed656f2bd9326eb86d56ddf412",
    "drizzle/0112_course360_launch_campaign_deliveries.sql": "27f0a0bcce4e6112fab5af34c6b127c83fb41aca408deff2a57035cb390092da",
    "drizzle/0113_course360_guest_purchase.sql": "385021f7b3174693aa968621e680208ae43cdbfc54667470c0bf5f20ee37a92c",
    "drizzle/0114_course360_digital_bundle_commerce.sql": "36bda36b919a481a8390489cc0dcca9ae3b5ff20e66cffb179064f27f511b6d9",
    "drizzle/0115_course360_continuation_school_inbox.sql": "7034dfdd68f73f273e23b9e793ee2f6c28a572560d79722726dd85d243df1877",
    "drizzle/lms-schema-adapted.ts": "b2819e2df46ad79a8e3edd8cf49291006d8421eb5712e8135a209a5296e88549",
    "drizzle/lms-schema-raw.ts": "a03929dde70d1071c2df996f518d89b743adf0471837eec321c010710073c32e",
    "drizzle/relations.ts": "85acb8ece8fbb5031fc56fa8c70338d9b8b06ef3b032391fff8532c6373c7186",
    "drizzle/schema.ts": "a65fea9029e5193b196de50f7fd68ea71c1a1db7436a338f895d858d8eb7bdd5",
    "fix_pricing_row.py": "0f3eb28ddc126ac08b3ce92c8ee707757bf1c6848196107bb581a40297a5489b",
    "migrate-app-versions.mjs": "c1e90e40f5ba9b6b06b3f3bf1bd73562e99002aa47580fb2d2dc95cc65882502",
    "migrate-forms.mjs": "7f3d8e6888ec030c2cd3035f9a8788c0e04b84a5e7e886c8bb278d4ac177339c",
    "migrate-forms2.mjs": "6a95b9e94a6d01a8c1c3c63556626203121d9691eaf41c9b46988bb69a57674c",
    "migrate-forms3.mjs": "ae796e579c06c2f466d617764d18075ec4770fb32a65aab199e95851fdcc3191",
    "migrate-forms4.mjs": "a4acaa962c2c83d6bf6b9e3e11441d20861ee1542087be8fbe575e09909d84da",
    "migrate-lesson-settings.mjs": "8960cfce2e19ac2e26d83efd670b5ade2dadbfd10072a3e17b4707d9256b0888",
    "migrate-media-lib.mjs": "5f156433353e6348d0e414dd9ecda455bc4958a68cca50eb93da1510028760f4",
    "migrate-notify.mjs": "30b6e41439ef41458edae64e2335e219e63c0ce4e4027b0d49d4c50a6399c3cf",
    "migrate-platform-policies.mjs": "01f6e31c036a3d5767b963751df510633c575320637e3e981ae6ea7cd0d0c1ff",
    "package.json": "4cdf0ebc45da30351f45ef2d2217f9b718876d0aa1c9097384d65d5700760c95",
    "patches/wouter@3.7.1.patch": "4e16e6ff3fde7d6c1024d3e0c8605dc9eb6afb690d0d49958c2f449091813072",
    "pnpm-lock.yaml": "7146bad0c07e71edc18a792441c41a907b128b03d92c342426bb0edd5c10e100",
    "pnpm-workspace.yaml": "aac5c40bc7d3be4981375ed2a3dc6d555649ccd7f9b6d2109ec9415e81822952",
    "railway.toml": "82355c6849d1fe002ffb1a977c8e573b790fc4b00d56d96cfc5ca4be58ff60bc",
    "replication-config.example.json": "a204fca134db1cf263e166f739f92fb2a538a0bc382ed8501c928c55337e1ed7",
    "run-migration.mjs": "cae43930be6cb8c66cbfe53155082cfaf359bfc9fbbccc9983dfe27f961a53b6",
    "scripts/QuizImportTemplate.xlsx": "1b9218a1ae18f49cf2ea881831e427c54746b588531e135e5e8fc3224f0d4193",
    "scripts/TeachificQuizImportTemplate.zip": "a1ba8d72376702fc951247c3a6ab46fc9a1cc96eeb593d1fff83805cf72cf986",
    "scripts/adapt-lms-schema.mjs": "cd6064047262b8e7a4768fb69d9bb3ece681b25594a28f5e3b4b82d55240e11a",
    "scripts/course360-repair-deny-network.cjs": "0d4f34eeb805e5206a56bf011607df6d82425de1055022bd625871eaffa08bfa",
    "scripts/course360LaunchContinuationReviewFixNoEnv.cjs": "69535d73d87483d8af34b9bbea9e3ef4ed33c7d66faeed6850927f4083f7365f",
    "scripts/course360LaunchReadinessDryRun.mjs": "a4207fc2a38544a46b52770902d79f0ac04fdd6126817d04f3d86b47b1f3c587",
    "scripts/failover-monitor.mjs": "6a0ba38c90517e2294bb079712d9e0007b39ecdea657731ba43397238b745af8",
    "scripts/generate_quiz_template.py": "dd445bf2f5fe85573077524a35ae718226d08f91f720a853c0d44afba0b8c93b",
    "scripts/load-replication-config.mjs": "ca0d57f892786dab3ff2e514bb35ffa97b3835c5f7e5673c8fcdd2a467307334",
    "scripts/migrate-confetti.mjs": "ec96bf7e20caac0b49af87216cf1b0d47e89ca9d17dc46d0c85e205930e5265e",
    "scripts/migrate-notes.mjs": "fd1fa118e7434188c691d9757dae4f30555afab76ae388a5b30f62a6b67474ac",
    "scripts/migrate-teachificpay.mjs": "08243e615a207ec7aec19d6838f29b47efa1c47287d4efa6154ff9c276ec6dae",
    "scripts/migrate-to-railway.mjs": "534d3067c388d8cea0e08898b5fe06e829cd1b8cd086a80018d137bcae245873",
    "scripts/seed-teachific-learn.mjs": "ab50fac61db61f1ab061f697f5bed0b866b196cc7c1e917e6d4a71a30b49d19c",
    "scripts/setup-cron.sh": "f7494dad5ef825751a522da02ae7c0bd5562d7596987d1f60ebcb073c68fa1cd",
    "scripts/setup-replication.mjs": "5bf0c2ac911ef2b34bbdfa186b60ca14e48c5b5f57cbc2da8f44bfc2c2939ae0",
    "scripts/strip-manus-runtime.mjs": "7f33e352c20f22d59d33a5ad5cb8bcfba4035ab7cd1f9568a09dc2675bf816f0",
    "scripts/sync-r2-bucket.mjs": "ed23deea0a7718d4b06840e3600ec7fa8c808d21accc1660c00d6cc18dab972d",
    "scripts/teachific-monitor.service": "969a371fa066adc5f0efa9d7526f3c848956105061cc90756bc1796ca399387c",
    "scripts/teachific-sync.service": "c2e464b582ba94bbccf216bedf52fe6304f7a9cb94345cb27242a4c040969d0e",
    "server/_core/context.ts": "38406259bc9e6fe4d67f1ee6977d64aa3d3d59bc080a65b3a230de045a332eb6",
    "server/_core/cookies.ts": "1a051cfcd80c0959fcceac31035e3be80d3611d6ac61307f1fe9eb5c47d728b5",
    "server/_core/dataApi.ts": "194ef8e309abde283a1132aa383af10ae583e27e983afa30dfcece3aa9ce27a7",
    "server/_core/email.ts": "1ef6689170ba74d0978bf05b1ab6fac8662896b1fca056a596814b1a03618b14",
    "server/_core/env.ts": "d46ad7c208dc3bf946261cd7b4d412f2831dae89e76a204b4ba68fbcf7f6e3ec",
    "server/_core/heartbeat.ts": "e9070208f34813a427d4a79207819acc2ac0d1de5244b4db55fe3a94bfe3f950",
    "server/_core/imageGeneration.ts": "ded064bba9a74a5463c6888b4b865302b3eabdbe484f13358c9508d140ed7004",
    "server/_core/index.ts": "7e1ecc268e5991983c3fc4cfdb85272dfe1ed17b3e77616d7bf6f065b219a16a",
    "server/_core/llm.ts": "2a39c8e914a046845628769d66fa5eb29c5c6c12cc2337f0769a3d3a9377f802",
    "server/_core/map.ts": "c04f24ee38ef6840d56053f3464091d164a6236fc36e37672d555a684461ab7e",
    "server/_core/notification.ts": "550bf6544bf792b6d13c68539679deb363b70fbf07c0dbde189a98787f66f003",
    "server/_core/oauth.ts": "6830f4e4db22b6c46747dd5c50350de302b40abf819a02bb2b4ca2f4863617c1",
    "server/_core/sdk.ts": "b1703ca6230259f539385bdf999a59ac311d29533f933c2c97334abd848f19c1",
    "server/_core/staticServer.ts": "0dde03fc9cec07cc6e14d50998e92d26d098984805219ca06ea7c3e66ea54a7f",
    "server/_core/storageProxy.ts": "77a73dc336e84d1ac72c321a391a89b272ce607c236a8102457555ec7e6579d1",
    "server/_core/systemRouter.ts": "61bb2c904da1fa08a425f8882aa3b23003bba7266ce00b2d9fcd685e5d4bffaf",
    "server/_core/trpc.ts": "2b593f4e34ce3b6ccda160207612b048d61447cbc02092ed5cfb0dd0647bf404",
    "server/_core/types/cookie.d.ts": "c2ed733d67b16ae4621164dbce09e99de0233b4a0ed05227bc35096822173c05",
    "server/_core/types/manusTypes.ts": "c7bbad136e317f731f4dee3ad67bd193738b69e6cdfb692cb1ef42ed2df46769",
    "server/_core/vite.ts": "eb4550377ac842f9a89c744f468aea304bf9d1308ef452ca5fcad6af353013df",
    "server/_core/voiceTranscription.ts": "4a7263956df782033bdb40f8c35b694eebb8f568f97f85bf1af92aa3f210c511",
    "server/activeOrganizationResolver.test.ts": "f178da93bfb8eb02fb04f671e53aef09b116b397d30444ae4c99a69fd40fff32",
    "server/activityVisibilityScope.test.ts": "8a1ffe8bf7287f64ee5af24cebd3b5abefcee025e42abfa5d9997b03c18c49e6",
    "server/aiCourseGenerator.test.ts": "eae63a7d4c8b7fce9cc0987f87dd10b949ba47b0eb99a58c6d39429afb94a664",
    "server/aiCourseQuickDraftScope.test.ts": "d34eb0748040d728b93149a41452ca75400c1a77533eea5f2a22f4c9c78cde3c",
    "server/analyticsPdfCourse360Branding.test.ts": "6aed71101bae7f5961adf29006aa9ddf77c1988bc99d4bcc2522b43c66c1b7ab",
    "server/apiPageCourse360Domain.test.ts": "9bc0eceb0da4084f2ec391c6dc4007ffe918cfe2c38ef7d0211d928cb1bcc11a",
    "server/appVersions.test.ts": "1ded087dc727fa6022ab285f832556a17d3429bd00838178496086a4c85f1491",
    "server/appVersionsSeed.ts": "d2ab56a6fd6ef6ba7135630dafb6722b101c5bcc7140c681bcb69c619af3f9c4",
    "server/audioStudio.test.ts": "f628e6c737aa6b71b71f92ba2a85da750608a81418813f6a7504d25a4978bfb2",
    "server/auth.logout.test.ts": "6d145e105ea0ff3bb0f4a3ad20978e44fde46396b56cdd54799597485d66491c",
    "server/authHelper.ts": "34107249956e9da372de5133cf58474e591b764a14204345837478fcd2fecb52",
    "server/authoringRouter.ts": "c2abcb3e1e318b7042b48682f2d345f9888dbc558fa68fc51f7b2ea9f9079582",
    "server/billingPageCourse360Branding.test.ts": "383c6539cff61bb89542e1d59677b8bf61960718948dd5479756de646846c599",
    "server/billingPlaceholderCleanup.test.ts": "f286d78b01c686c58c77c9f1eaae8428d8d524a69bab0e9a926d50581848155a",
    "server/blueprintPurchase.test.ts": "3a86517bbe523388a9c837fd985d6f6a1254c076c80fbe8dd21dbd35db896f98",
    "server/blueprintPurchaseWebhook.ts": "e65991907da73db40bfeafa1959763ebb24787af68ffa0fcae776aab1ad68635",
    "server/blueprintReferral.test.ts": "15d94a9c0c83f200bb1c3fbca0a9c84407d3a2b8cfcc6f1e74dc2bc574f4c74b",
    "server/bookvault.ts": "f8d56f1918b26439e4808deeddffc7118fc591351719996cd2013df137eb2192",
    "server/brandDisplayConfig.test.ts": "2ae126b382f1672d94e80038bf48e4ceb2e9dc8fc9820c01be3c82cb147e9de6",
    "server/canonicalCourse360Domain.test.ts": "9c2bb6dc1d13ed5ef9f2b1deac300fb150d8c0a3033cce74f4516d6a13621acf",
    "server/cert-notes-drip.test.ts": "1056ca912d04c22c653c4ebbe5713b8ca839895e337aea9996094bb9e72aaba1",
    "server/certificateEmailBranding.test.ts": "42ff039c4f53b0e9dce3c23bdaf7eaf43758563018323c62647266b439a14e64",
    "server/certificateGenerator.ts": "7d0940ace6d4f2038c0ab422284250677e40c20f6645510dbfe6a9c5cb508f29",
    "server/certificateGeneratorFallback.test.ts": "832cf4af12a7f02f6f748b3111be867b6b81bae56df561cce33245b2576fb02a",
    "server/certificateIssuanceOrgScope.test.ts": "546a767e71cd5e716db05122e9ff7f2412a0393b06fa509f1d270c692b0100a4",
    "server/certificateSettingsCourse360Branding.test.ts": "f3b3c7fefa76b52aa4b0a8d6e074055593897867561b3f90a56d4fb976e13748",
    "server/certificateTemplates.test.ts": "1756c2783f7d15a04ab4fdb7fac6dbb3caf6c820896dac57dcaaef9d916bff70",
    "server/checkoutPricingDollarContracts.test.ts": "bff7b1b957833c2d6d321874a05aa68295263ef509cb6ecdb99c8203c8d75eee",
    "server/checkoutTerms.test.ts": "1215ece60be1681081425b1cc420217760203ea01c1513b6eba83e6c6be1f6ce",
    "server/chunkedUploadRoutes.ts": "4a1a227b90053d847df9926849cc1073108bfe5116590659144e72a065e15fbe",
    "server/cloudflareTokenConnection.test.ts": "55e6f14f76454b865e6a046c3a6ade7d81ea78b1a1cd6f139183da8ea159c4ee",
    "server/cmeActivityDateFields.test.ts": "5af17a5b732b8a04ba2e8370aa9d449a67a7e247c7bf2bda7ad1ef044537f822",
    "server/cmeActivityReportAuthorization.test.ts": "37abac4accc555834c29fbf928489a34be91156d693339b7385f0d752548a5e1",
    "server/cmeCardioserv.test.ts": "32b719e611a2b46f6aa1228ff29cea100efabcd242e5cea8c80144c2c90c4b29",
    "server/cmeDisclosure.test.ts": "a371a8e042c43c67c8a4250a99fc94e87576645e8ea5d03fb1ab47ad4160011f",
    "server/cmeNavigationVisibility.test.ts": "48aff3e16d8f276179a431c5f9d17fe4d0f2c90dd18908dfef125113b0208918",
    "server/cohortLearnerGroupIsolation.test.ts": "8c294f8c8e5b6175b6ac288ab54625d76c4afb7bdcebb0fd5b70a960bc2d4660",
    "server/cohortParticipantEmailHandoff.test.ts": "f0341f06f8673a9d638312ec5014377bde996f8db7870ff6ad18e5d311e2a8ec",
    "server/communityRouter.ts": "c8d68240b0067f925638e11b170a0ca1002152c040d720b65f7175a1b497d681",
    "server/contactDomainScope.test.ts": "08913e18a77dca73363dbee0573dcc61a0a530552d0097bd8bf8fabcfecfacdd",
    "server/contentRoutes.ts": "ee09f0a3cd1e70e2ed1fbeafdc39ba30a5df147ca0131e15f2bd8fc0988fba3e",
    "server/course360AccountSetupEntry.test.tsx": "dbd31a7e0ad2ea6bdd4b3b6d5dbd6774f2ad5c877243ead263f228a8cf0d79b4",
    "server/course360AiControlsRepair.test.ts": "c53cf1e3844d4e0e60819dc0a4106cd5b943aa380fd195dca0a255baa7b361eb",
    "server/course360AiIntegratedRouter.test.ts": "4266eba73e9d334ecb32a615dbcb06f149627d0e5bb524a97740a4fb8fe2f8ef",
    "server/course360AiIntegratedUi.test.ts": "ee9cb7a54ee4bfc837a61636781b680482c9fc784a8569bcf34c6622c918f51c",
    "server/course360AiIntegratedUpload.test.ts": "5dc6443fd82624503e1b2ec0d3cba84e34517dbd89c6eeffe5bc054e879aeceb",
    "server/course360AiOutlineRouterRepair.test.ts": "27a6ae7c73ddfc0a9c1fe5acae56583489371250393a45962a83f1bfdb4fa921",
    "server/course360AiPreviewRepair.test.ts": "ec3fec8706b2231b63d39588f95fe74f4e144a153bdd7080f5a905b845a97bc1",
    "server/course360AiProviderRepair.test.ts": "8260e958cd49d16e5afa3fef726b0fbee69afcd828703d9da8ccb9ab479c3f27",
    "server/course360AiSourcesRepair.test.ts": "6255cdf090fd608e1bb426d933e415e50eeed5b6438bbb4c5eaed457cec6e331",
    "server/course360AppAccessUi.test.tsx": "327f7144e72e2453397b27869c328a6d639a5ee181f05359ae29748dcf797888",
    "server/course360AppBillingRoutes.test.ts": "342616920645780c51801bab63cafbf64732e801297b7fe68e011a446a394ec2",
    "server/course360AppLoginReturn.test.ts": "4c0540fae1ff52a251d3fc0919f593492399e3595dd4aa6ec3c262b8b3a68eb1",
    "server/course360AppRootAuthorization.test.ts": "42b482182b8feb9141078424b1fbb1c7e6edfbe0815c2a7495c7860a3f57ac9d",
    "server/course360AppRouteMount.test.ts": "47bf2f9d1028315350a98e6a10cce454df0b065483c207de4c0b47b7cd19f499",
    "server/course360ApprovedPriceUiRepair.test.ts": "5fd3addb6e6c71be9e7083eb2474c499f7b2f00e25cbe80d13f5882a3826d534",
    "server/course360ApprovedPricing.test.ts": "99369baba6338c34dd5fb819d75f2d92ce5ece080e8afe0effc790bb56df6607",
    "server/course360BillingAccessRepairs.test.ts": "7f0a9e0f76ce5bbc0f9bda54d4fc00c63beacf3a50051e35d8acfcb6fd5cfc12",
    "server/course360BillingCatalogRepairs.test.ts": "87dc4532f3bcfed5da485aab20d85e1143dbc0afa302db7a88e034e3999b270a",
    "server/course360BillingRepairs.test.ts": "817af39bf16aaaf3fcc5715aeb3e6cd568069f7f1c157759effa78d1c57df51c",
    "server/course360BillingState.ts": "b7738b44586d0cf229b5d52df8c7a62e82b44e7f7187d3126c8ad96f93dc06ee",
    "server/course360BuilderServerTenantRepair.test.ts": "511156a984d74cf14a4579940d0418b930f3f056994faeec977a7cdd10332b59",
    "server/course360CreatorAiDraftEngine.ts": "b73198b6b7203f9b728423a5ba5b8caede09dcb30a25028ce8d132b0bd69581c",
    "server/course360CreatorAiPptxControls.test.tsx": "0b830580e009f8666a8bf441cdf700a53251ebf4d77e845f184d3940c1148ec2",
    "server/course360CreatorAiPptxPackage.test.ts": "dbd199f48aa7a4cce8141be88d983edf0886a5883624e0fbeb331a33ebd988ba",
    "server/course360CreatorAiPptxRouter.test.ts": "8b2c48e0203a6758c0fb7cb9193192d6ab963be9f5fed622735a74a1c36852ed",
    "server/course360CreatorAiProviderBounded.test.ts": "0ed1a2d20f67a31dd12d47e0c4378a61bd069e43090586b6e6b660959af05cbc",
    "server/course360CreatorAiProviderBounded.ts": "a7cb352b79af13d4abcd06f2e640a2d703f4a7f2ecfe3dcaf7dcd53734c38927",
    "server/course360CreatorEditor.test.tsx": "64cef8195b443504bcfe0777a789cefaa6033b06d7249b2987475c6ec25bc767",
    "server/course360CreatorExchangeProcedures.ts": "b7110e3c657edb538aafbd52c261355dc520dc203c1aeaa8436aa972d7a422a0",
    "server/course360CreatorExchangeReviewTickets.ts": "13550389b53fdaab57758fb0f123c80dfdebdc90a522ddbe22b205d7846cf53d",
    "server/course360CreatorImageBytes.ts": "b16f8ff37aff88c50f5601a69ff4977b977c08fc81c6c4ea73dd2fa448a4eb6d",
    "server/course360CreatorImageControls.test.tsx": "93fa754ca8965d6104b6344c39bb44558be21248b4414c3ed9b76d4deb6a773f",
    "server/course360CreatorImageProcedures.test.ts": "3a0ce152aefb0130b81e23262d9cf9c945cff6dcfb218043f13f907f2ea2f4bb",
    "server/course360CreatorImageProcedures.ts": "1675a52206b28f9849b5619f0e876c8a1c8a25e0f5f9b02904f60ebd241b7ab0",
    "server/course360CreatorImageProvider.test.ts": "f78eba0a44f5567051a992a24ecb833e6b1d22368282ca73daa9a247e0ca9c74",
    "server/course360CreatorImageProvider.ts": "ada8872673764d54d6140598b19133c79d920019814e790a8b5b1b6a6f91d4f9",
    "server/course360CreatorImageStorage.test.ts": "2dcaa1b9518398ff772ccbc1f914e288bfb5fd7bae90e5c9139a8cc9bc725c54",
    "server/course360CreatorImageStorage.ts": "0eb9af07886806c1b8e7a9951a742ff970adf624d4005b36b05887e7783e3bc6",
    "server/course360CreatorImageTestFixtures.ts": "0b88003370b17b942d255488fda3ad25bbb6e6d848c8d35f99874025fe41d08c",
    "server/course360CreatorMedia.ts": "00d7674cbaf1e9380e2046d867443c9fbce3557cd24b4dc733e276b52c27e3ca",
    "server/course360CreatorPptxExchange.ts": "eb9fd688cae92ec50c7fe9bcfbb0f0d36070bc43e0615b2eced17750e4529112",
    "server/course360CreatorPptxSafePackage.ts": "d9db7a7d81d7e6550e60e45c2f8f8f0759a39ac7f226d31870e0290ae1ea3e77",
    "server/course360CreatorRouter.test.ts": "d7a67b7524e0aaca0d7163d902aca1243456f8f5883d9442e147dd52d8584fe4",
    "server/course360CreatorRuntime.test.ts": "86ad279f6c8e3a1e13fea69d902e13f4fec8818a99c8f47c5dd232927768e87f",
    "server/course360CreatorSchoolPublish.test.ts": "2e7288c34d3c574b7cb22c970d53b87ba16ba95a46012fb5f946ebc2f6f95f51",
    "server/course360CreatorSchoolPublishArtifact.ts": "cfd96fa5e6934e6b8158ff529d9455926304c6acbc4d3e0197ced9d2aa3712c7",
    "server/course360CreatorSchoolPublishPlayer.test.tsx": "bad483c98a7b2424c0ab7052dcdc1328148f371e23a6fd3298a907f24ddeb8a2",
    "server/course360CreatorSchoolPublishProcedures.ts": "8d269e8e7bef156359acc50dbdadc527a4cb45d75ac84b9304f4eae32574129e",
    "server/course360CreatorSchoolPublishStorage.test.ts": "21330a3605e1f2d46e4ca4abc05825b4d24e202e2c8d8a246c0beaf98c36ead1",
    "server/course360CreatorSchoolPublishStorage.ts": "4ffb36f108191d372dbd158126b48e3f2f76b1b4b174e8c14a450317f0da6f77",
    "server/course360CreatorSchoolPublishUi.test.tsx": "3193c22c8c9155c0d75cf07491a03d28053ec90ae1a7e634ca8c07fb012f9557",
    "server/course360CreatorSettingsSave.test.tsx": "8929784db63b617a4ec8f62d3dd6ddbea121bfc9f169630d1074eaa8a6ecf2fd",
    "server/course360CrossToolAccountSetupUi.test.tsx": "350c11606b72a5cb40c53170594700c3921946c5ca70604437cfff68577806c5",
    "server/course360CrossToolCaller.test.ts": "747977a8cdaa29085115aa5d788d3a3f2a18bacc45c96045b92ea97fb55e3e5f",
    "server/course360CrossToolCheckoutUi.test.tsx": "9fdcfa536a957dc4a9e9c50700d3c0d597d1c835806d9abdde556d0e5ab94825",
    "server/course360CrossToolColumnSelection.test.tsx": "1df96812f614ce7b6c948886c0806b6379dd8b6301e5346663349c12113d91e7",
    "server/course360CrossToolHomepageOrder.test.tsx": "725c534dfe9af8baea0569530066a856511b3690e652bfdbf7f3ce804543f9d9",
    "server/course360CrossToolIngress.test.ts": "a6ae28ccd2732a587a923940f41e4ca084c15d4f35faf7a727657e3717b56d9f",
    "server/course360CrossToolLoginMarketingCopy.test.tsx": "1111ef9b0ebf58b1f5dfa30a397f24d9ead0a6145845411c44d7e4e0b0788fbb",
    "server/course360CrossToolMarketing.test.tsx": "a518427c29f36622b78f26c7ad925f4e10d9fa71266a67c4e24b2fff8026129a",
    "server/course360CrossToolMobileEditor.test.tsx": "7d7b5cf7412189c0d5028bcd250d420306b60ab245269983ade80f11ee42cf95",
    "server/course360CrossToolMobilePreservation.test.ts": "d6b50797dd94c78740f451d20935fdab263a9b8b6155e11f83d2f7d929123663",
    "server/course360CrossToolMobileSync.test.tsx": "4c245d024b2e45e2d9fc817ac16ef8d92ba8c02020280e4e65e16a0bf2ae2b73",
    "server/course360CrossToolMobileSyncPreservation.test.tsx": "5ed7a1ceb32d3d50f70f3f320264c715f7e6c79737e6a41c05e4d9c89375bbf0",
    "server/course360CrossToolOffers.test.ts": "5fb4365e6de84417ecc732e7aaef3624532530eaecec0f3b772ab72d70987512",
    "server/course360CrossToolOnboardingReadiness.test.ts": "1e2a575bf74f9cacd67c789539d2d4c0eeabba64c8baaf1d96099ff1c2036db7",
    "server/course360CrossToolPaidSchoolClaimsUi.test.tsx": "e8158e633038956fd7182b4cfcbbe3c569c8db5e315ed5b397d363d310c884a6",
    "server/course360CrossToolPalette.test.tsx": "8d558e649801642f0d0119e6c3dfb2888cb5fe19f0d50e77121edbea721d1010",
    "server/course360CrossToolProcedures.ts": "f67060067b491eb530b35b27835be414b2fcb2e6a1e7aa9d8ab5553da68e4576",
    "server/course360CrossToolTestFixture.ts": "ee34a14f3e049e090ab998c22d5e6bff4d2cb74bf4f4d53ce64ee779eb8574c5",
    "server/course360CrossToolTrademarkConsistency.test.ts": "c208b7665d114e7d35db7456b79ce05759d9040e0aae3c05e6597f01744121c3",
    "server/course360CrossToolVerifiedCatalog.test.ts": "4324b1f52fe328710c6c4d00d5e8d84873b700a8296cd232c30d7217598a7333",
    "server/course360EmbeddedRepair.test.ts": "4821f6f9320abaec3f00f36e9598e09f3daeee1ed74ecf6dd9f889b23f3d6e6b",
    "server/course360FunnelAiUi.regression.test.ts": "49eaa44cc93f125ec482034dec0b5389027f80c75d8da48b8d80fdfce7080e1d",
    "server/course360FunnelGeneration.regression.test.ts": "760db0b02fa4348d387c6451e5e9ad7b113ec17192964ab0553054f98631abfc",
    "server/course360FunnelLearnUi.regression.test.ts": "a19351b8865445605d30958a8ca60d5e400c63712c764431a6984eabc5f9e334",
    "server/course360FunnelNativeUi.regression.test.ts": "a7e7def71157523f523d3be015a15032caae226353f4df722f2ab098606fb903",
    "server/course360FunnelRouter.regression.test.ts": "00abf4cf35a3ffd2102d409a1c8209b18c7a98f24309cf0dc56b902b8d300a24",
    "server/course360FunnelStore.regression.test.ts": "8ddc3eb9e16df933aa9bfa23df86ce6e5483ab9245107e0b1b20734a0ca63b62",
    "server/course360FunnelVisualIntegration.test.ts": "df5900f4510cf322b01e722d838a077f5adff42776154123a46020ae9846d018",
    "server/course360InlineCheckoutIntegration.test.ts": "50460f9a3223d731287390689fcbceb24da41752cbcfe30bdb379174d201ebd6",
    "server/course360LandingAiDraft.test.ts": "09497b4e0ab0431b764da7f909c166b2c91edab6b076fb46f32d05efd5054d3b",
    "server/course360LandingRendering.test.ts": "fbac2ffd1d7bbaf8aba45688c88b63e0eff92d6d75509ea60cc9b40bd2507689",
    "server/course360LaunchContinuationBillingUi.test.ts": "ef3d87376616733d4b6b463d34c1aac2364c1edd843c47b4b9da9e6398c87b38",
    "server/course360LaunchContinuationConsentActions.ts": "b4723e4ea035bb53fd5f87db74806faca4fd1dea9935bb2cdf51879f35e76e0f",
    "server/course360LaunchContinuationConsentContract.test.ts": "b75a9b2642999dc2bba91817395d44f4af11ea39e4f21eccca3574e87d931b90",
    "server/course360LaunchContinuationConsentFixtures.ts": "0a8ef28eca9bcf5f6124ed17fbd666ce3b3e3862e4b4243258f00777a3ab1861",
    "server/course360LaunchContinuationConsentUi.test.ts": "106677fa8a1a34003db80e54381bdb8e4961f1a2b32037c2bdea6c7911851d74",
    "server/course360LaunchContinuationDigitalBundle.test.ts": "304954bbc2bc6ec56b1a1ab706b905d2c10ba6230adb150c5eb0016b4ecb8eda",
    "server/course360LaunchContinuationGuestPurchase.test.ts": "9d815e55ef8285b8bfe144234d6b187a0ad04bd4af51f9c1bccb6eb68213ffa7",
    "server/course360LaunchContinuationGuestUi.test.ts": "aafe1f2668d213969d86ec069eb9b400e0950540a83f7b32af7c39bf07d38223",
    "server/course360LaunchContinuationIdentityCrossTool.test.ts": "c3d1bd8d6845649cbf34ecd372fb599f7e1c8514cdf6bb3f98c3dd35e4784404",
    "server/course360LaunchContinuationIdentityProvisioning.test.ts": "28013e0390f902b3ddd732fbecf608f45b0480bb36f9a33c7579b964bcde624d",
    "server/course360LaunchContinuationIdentityTestDb.ts": "f58962b6e2d3d42d37c0f0de0349d70138aa34858e41c42e917b750da1cb9a1c",
    "server/course360LaunchContinuationIdentityWriters.test.ts": "cd53e36f1e6e0da1dbd2b72338144d5d4618b21d3b61d2d0f848efbc0da0a8cc",
    "server/course360LaunchContinuationIntegrationConsent.test.ts": "e43aaffd35efab9b245a4d1ae0bf61721491cac559fcd77f15b8c9796dcf486e",
    "server/course360LaunchContinuationIntegrationDeletion.test.ts": "d6da63f65714c5cae12c566a7b080cdc362ab1281a919c76eb6970bd5ab836ab",
    "server/course360LaunchContinuationIntegrationDownload.test.ts": "0613d11508fbc0a93929daad74fb1a24c39d83dec79137eb733593d831b7a79e",
    "server/course360LaunchContinuationIntegrationInbox.test.ts": "68b44341bb1fd3dd0e9e47525041c71b2b1062a2559ddbadd310acaa1cf38ab8",
    "server/course360LaunchContinuationIntegrationPreservation.test.ts": "c5eb03092a4d995a2ebbf5bdff919324d9f8c28d417ab4604e749b161a9ecc31",
    "server/course360LaunchContinuationIntegrationSignedGuest.test.ts": "96fc7f23800dbe5d57759b113a12c53b6fe8ca7e9ef8d3f98f3733468256365b",
    "server/course360LaunchContinuationPreservation.ts": "ab7e43be2d10d0fc5eb2da44d80d7398976557b65997339954bd85eccd442ea7",
    "server/course360LaunchContinuationQuestionReviewContract.test.ts": "de647b7f3e6a431603fc4c603e34334697245737643fe00de2e32ba158fdad74",
    "server/course360LaunchContinuationQuestionReviewUi.test.ts": "081d8ec19cb155d0a25b65f3bb64e2411883ea5566d7b01f4e5c8733edd653ae",
    "server/course360LaunchContinuationReviewFixBillingMembership.test.ts": "61ec03fccfd261faeda12f3efe5e0ebed2afcfba73a61a0fad6ad8a7b7d74872",
    "server/course360LaunchContinuationReviewFixGuestBinding.test.ts": "ab351345f24c558268de88e4a934c63abbcffd735ac975f871217c891ee8c8f2",
    "server/course360LaunchContinuationReviewFixGuestCurrency.test.ts": "e88e71231ed0e9c32e624408653d8952a802fd0df5c884f3d307daa7984da6a3",
    "server/course360LaunchContinuationReviewFixGuestDownloadScope.test.ts": "f876eab14741be3823581daecd4af8e29956f7f979faed14e00a6789d09eeccf",
    "server/course360LaunchContinuationReviewFixPreservation.test.ts": "a6feb44d42d9019d0e4090993cacd40fce9ffe48cf647aab36b216bbc6a412a7",
    "server/course360LaunchContinuationReviewFixPreservation.ts": "a891d89fb1d36e0e980c7c4321f5daace7f787063e068baf1844adc9eaa3901c",
    "server/course360LaunchCorrectiveCommerce.test.ts": "6cdda4b3823b6868f1071482b43886616780f998a65d6688d81c43e67429e7d9",
    "server/course360LaunchCorrectiveCommercePreservation.test.ts": "ae735102df28b6e18ddc5164c463653f4b4360b9a3b1c432f67ed50b00a04a16",
    "server/course360LaunchCorrectiveCommercePreservation.ts": "02e0985a26002a5c4865efca285cbb0223cdaf5fc080a92a1847ea5209755144",
    "server/course360LaunchCorrectiveIntegrator.test.ts": "37e7deb9bb6cbe667fed4dd24affd00aef97c32df9970c00c43a9e5fe713ba0e",
    "server/course360LaunchCorrectiveRegressionDb.ts": "552aa7d6d0636b263bf8cd4e7a26ae4c50960bad3f1110c9496c644ccc5446d2",
    "server/course360LaunchCorrectiveRegressionFixtures.ts": "c89ba7e880a913374d2b4238617eaa1f52ca01952921e0a370ea737ce8499808",
    "server/course360LaunchCorrectiveRegressionSource.ts": "f0d184b7f4d78477442348b71b9c18fdbcdcc006bfdf9a11c8ce2d07cf9dc704",
    "server/course360LaunchCorrectiveRegressions.test.ts": "64f669ec5022ccede7bf457782ef5de1b3a6d9139a861c6d88d3cffe10d81914",
    "server/course360LaunchCorrectiveSecurity.test.ts": "5f9d32bbda4228b0fc95ef2560976c61dd47cbf67f2b55265c957e5fc01ff01f",
    "server/course360LaunchCorrectiveSecurityTestDb.ts": "cf0c69838be78d688523a8924d8815660e714fb6340c6eb822801ba528078723",
    "server/course360LaunchForms360Navigation.test.ts": "52e7318c73ebc21d445bf8a4f6809aeaa58c5867a29c7b6f63da4c8418c29f70",
    "server/course360LaunchForms360Preservation.test.ts": "48a4ed7393dd94e58d2c43ec01080dfa1300dc5e277ead4503a12f0333ffab39",
    "server/course360LaunchForms360Preservation.ts": "d974ba88a63e575c49b298dd4e04463abb84cb4553ce2640f96658eee2f6f453",
    "server/course360LaunchLmsAuthoring.test.ts": "e3dd610b951d3421fcd29c841d0490bb4d0081290f8f170e36be14d08024b355",
    "server/course360LaunchLmsJourney.test.ts": "5fc822a074e8a25451bad3523bd9dbf26456bbbcda1396970d9683227177a61c",
    "server/course360LaunchLmsLegacy.test.ts": "8e95c50bb6eb7c9a73d48b11242ba05afceb4044b79a4fca3763a5d2c60e4d28",
    "server/course360LaunchLmsPreservation.test.ts": "043622843ae7335977905462985412705138400a31a2fa208be0725ac330e632",
    "server/course360LaunchLmsPreservation.ts": "2047c9799447022581f93687783706546bdc6dd4965a20594b1f8c1af0cc3262",
    "server/course360LaunchLmsTestDb.ts": "d35a0d280f5c2df101ba1793239f40987f35cfd318eae4c02ca9902960c77d69",
    "server/course360LaunchLmsUi.test.tsx": "3d552621b63e9b0b402e657af86b6140d431c08ae8128518ac0ce5d8724b4dd8",
    "server/course360LaunchOnboardingCaller.test.ts": "5c86a5d2f324949837111af4d1d2b4763d65e6368782f513438a43c3c82c4dd0",
    "server/course360LaunchOnboardingCatalog.test.ts": "da4289c41fc46022ff267dff9bd16506854389df1a95d31f047a4b2a1817f939",
    "server/course360LaunchOnboardingDelivery.test.ts": "c56419b7dd01b3d7fab9e4d3acdb5ca3426702992ba61361bd549b43be5d4073",
    "server/course360LaunchOnboardingFunnel.test.ts": "9f1f4e16b707aab80c0ca8f393e3663b4b8cc7cf0baff7b4572a97476d31db8e",
    "server/course360LaunchOnboardingPolicy.test.ts": "c8b55bf741958a70b4d8b6b6bb29be9d28072b655f56135948c57c885b93605a",
    "server/course360LaunchOnboardingPreservation.test.ts": "17c45ccaf7b7695d415f6018277f02d7c81248ade39080bb84e2958eb944c448",
    "server/course360LaunchOnboardingPreservation.ts": "462519c02208d4b297115599d2657de0d12b41f45193aaeeef1d60e38fc70514",
    "server/course360LaunchOnboardingRecovery.test.ts": "4dafbc3dabe74c9fd05adc39cbde7f8e7da72383ffb2dcfa243e2197fbcf3898",
    "server/course360LaunchOnboardingTestDb.ts": "8030028724e8c0c770a58d42b98da58aa77c23a06852319536c409d86b49b989",
    "server/course360LaunchOnboardingTransport.test.ts": "9b3890b63742d890fb34e29562a89c817b1031fa16a5e979757f3d2476f053ee",
    "server/course360LaunchOwnerDashboard.test.tsx": "92e8210b31db1e0ecb47c64df3bbf9085f501a843fd3297071f52f5eeffdae9a",
    "server/course360LaunchOwnerLogin.test.tsx": "509843ef1dde228c388c3f2ed51b2f12fd506603617d79ffba07e4d6404b7235",
    "server/course360LaunchOwnerPreservation.test.ts": "7b603afe681a0dc30c0425c4cd25d286885bc19404706ac4dfc734e8f2a00a01",
    "server/course360LaunchOwnerPreservation.ts": "498f4625212869f807197d24c75efa797a7b6ba37120d18e6b93d8cb4de47ea7",
    "server/course360LaunchOwnerScope.test.tsx": "f6118a78a0bb860f1f4ac050fc76c870a10365274781caaae048de456eaa1b65",
    "server/course360LaunchPaidToolsAuthority.test.ts": "94a4b2effa7936263b0a9060e692b6b0b97942c5893cf6c12bd9ba2a9b8ca7b1",
    "server/course360LaunchPaidToolsCampaign.test.ts": "397553dccdadb8a0160a498c9a4cdbf86ffd32af7b51fd432914b6e16a97d9e0",
    "server/course360LaunchPaidToolsDelivery.test.ts": "50d7276e139cc40f3c49ac278dfe4e1ef4c92be7a7ce6b1b47b049788bc8fe6a",
    "server/course360LaunchPaidToolsLegacySend.test.ts": "47c9ecff08d3787f48f094a2a208880962d559dc2d7aead27ed6613f13c9455d",
    "server/course360LaunchPaidToolsLicenseUi.test.tsx": "e73bca90a4f012270cdf8c3c99f3bcf2d7ab38dea3e6ba011e58cc57d02f0c8f",
    "server/course360LaunchPaidToolsOffers.test.tsx": "6d06a3fb6209654c32ae0cd3fec544b18da5456392223423138e5c3cc0520efc",
    "server/course360LaunchPaidToolsPreservation.test.ts": "d0631a3aede8187cb5ec66d3b093a31ed470472433c48e7df0a1b00c3d1590ae",
    "server/course360LaunchPaidToolsPreservation.ts": "14985e9c735b7e21b65be7afd3fc859d196ba98e6a8928ec039d13437b115ab8",
    "server/course360LaunchPaidToolsQuiz.test.ts": "592f0bc3036deb9159906c9085a730d4de19e0bafdc07953ac7b8165350ce019",
    "server/course360LaunchPaidToolsTestHarness.ts": "8f945d1aba098a88c0bd967b7b511844eead89bbc2993ff325a5fbf6d9e2f439",
    "server/course360LaunchPaidToolsToolbar.test.tsx": "865004ee1fbcea2c3f4d094f483ab83a83160ec7ef883ab130cc55028f2216fc",
    "server/course360LaunchPaidToolsWorkflow.test.ts": "a829247dae102ae49b07ac1bfc2e70d90625c3fcbbc506914eb1586dca3bf93e",
    "server/course360LaunchReadiness.test.ts": "9c3748a9fe763acbd7c083bf4dcf4666900dd4f58ac6701a60a4eedb880e2af2",
    "server/course360LaunchReadinessBootstrap.test.ts": "bafd0336754131342d3eefc083137ff0a1deaac3268237aa75950906f9713bb9",
    "server/course360LaunchReadinessDryRun.test.ts": "c17a4568529f7a0c58cbc619e8d52dda2f96c7e15965d8bb0c50a9f6f4f2e889",
    "server/course360LaunchReadinessJobs.test.ts": "0371e57d61a9dcea394fa6144b8762080b520291cbba4713d92b66f65af875f1",
    "server/course360LaunchReadinessPreservation.test.ts": "cd7ef682028485f275e34a5c233df6484c223a78032be7cbd3a928727eea766c",
    "server/course360LaunchReadinessPreservation.ts": "0f4c701cb8e68ad48fee58ffa099cd4eaa168da5628c6c89c68c65da55e77607",
    "server/course360LaunchReadinessRecovery.test.ts": "e0c8367704ec45b9dc7426464e60bb0091e20c149456344b2bd56d1c60a3d3f9",
    "server/course360LaunchReadinessRuntime.test.ts": "2796751c01daf41e5fabbc1a2fd508b5ecda86b4db799b7c46114288ac20ca38",
    "server/course360LaunchRepairIdentity.test.ts": "4220a50352e2696a8dfd6eb6cfeebacfc5c1d27052bcbd0121875dab47db6551",
    "server/course360LaunchRepairIntegrationPreservation.ts": "b1644788517714b5b1c9bac986682f4a7ce873a0dc03eb9685dee0eaad424ea7",
    "server/course360LaunchRepairPreservation.test.ts": "f7a2371ac5512a4426e100c1eb405be513e5275e5a9a4420e6648adc6271d37a",
    "server/course360LaunchRepairPreservation.ts": "aaec5041e55e882efb28f3d3e2766ecb0c5c94da03f19bb515bcba88575f7be7",
    "server/course360LaunchSchoolCommerce.test.ts": "5297c8def081efb2d82964d87f1df5a97057769a4a3c189668395a3df348266e",
    "server/course360LaunchSchoolCommerceDelivery.test.ts": "0160e2aa81833a757c57982e877c473100c4abdbbe797d6fc2cba72f55e0eb43",
    "server/course360LaunchSchoolCommerceLanding.test.tsx": "d88d670a15873ef1e425152d990014ec90ef83383f18a1368cc71ffc3a21ff9a",
    "server/course360LaunchSchoolCommercePreservation.test.ts": "e1b7b8649920b45de1612a47ddc60db9c719d3bee011fea395cdb55313263ff4",
    "server/course360LaunchSchoolCommercePreservation.ts": "b6107543425ef1b790a8380d0d72ff68b27d5587c80d12f08a80bc3f8806b8e6",
    "server/course360LaunchSchoolCommerceRouters.test.ts": "1e84ca12ba8bcd1851565a6723517cee7c64f18097b164a46c8102c7b80aa092",
    "server/course360LaunchTenantIdentity.test.ts": "d2e10caffb9892954a9998bd3b77ddd6ef8a5dfba0e72b9ec0d75303bf00a465",
    "server/course360LaunchTenantInvitations.test.ts": "2ed3375145fbb9699e492386af8df97946100ba53da17c2d5e3fee3d4404ad76",
    "server/course360LaunchTenantLinks.test.ts": "84603ef21a54288446cceda039071cc370de1e2bec2aa640411724c51098f9e8",
    "server/course360LaunchTenantSecurity.test.ts": "3a75d1376fcc608e0c3549c2605664512d93a4e00b5f42cc712f72b51edd7003",
    "server/course360LaunchTenantTestHarness.ts": "b53cc185c143afe76b4b589fcec3b6c99e556125fac920f24ebc8639aa88e344",
    "server/course360LaunchWebinarDuplication.test.ts": "33e1c94655d3dc63b4163721671030976376af610059728bb571ca3d6f35bcf7",
    "server/course360LaunchWebinarDuplicationUi.test.tsx": "5d75ad1fb22f4d756b494649cbcf6684649f03ada21c565c26c7a67c5d578e63",
    "server/course360LaunchWebinarPreservation.test.ts": "aa9fa3d759204ba440a832a50800955fbfcb18440d729d3053b42720db93a528",
    "server/course360LaunchWebinarPreservation.ts": "ca12917cd40d7abdeeeaa8d3c6c23aaf051c7f939b13a7bf51588146e09d3a11",
    "server/course360LearnBranding.test.ts": "8d49de9ba174593740524898057ac7ef593dddbf706c4c60faa3ab592d662ae9",
    "server/course360LiveStripeConfiguration.test.ts": "93feefd6a3b1c2ffe21f007a1e63d024a17263d155777cabe07c9f8e849d31db",
    "server/course360MainAccountMediaServer.test.ts": "7cbbad635fe0543e64146b9a715bef2cc9fcda744acf49106900e1cb29884858",
    "server/course360MainAccountMediaToolExports.test.ts": "58ec6c2d5c957b4cd3632306f4e9d974c14b1d00103bfbbc63a64d03b0babd8a",
    "server/course360MainAccountMediaUi.test.ts": "82823a53a7454ace4e66d3b1675459fd7d6197563b52d674be53e841c85c23bd",
    "server/course360MediaLibraryPickerCompatibility.test.ts": "189b5961847baada36c60c01ee39251f0144438e4649dd491f19f80b34ae5671",
    "server/course360MobileEditorPreservation.ts": "bbfffed76bea6e9c99d4624e2084efaf49b40375c73238af4891a74db6ed1bf2",
    "server/course360MobileSyncPreservation.ts": "4009ed8370e45631e14018e22ce381b63f1829d478c4f09cd179465948e23e80",
    "server/course360NativeCompletionGate.test.ts": "b48a849c718f52d5e0a604c0a6ebeba9e305bad08a270b8becab05a0065e899d",
    "server/course360NativeCourseQuizReact.test.tsx": "7469496ae29362969d81611a1a24b665f0c4712406f095fca0ab089b1d7b888c",
    "server/course360NativeCourseQuizRuntime.test.ts": "88d0e4a1df7ae2a7a8051f8963a6974ae326307bedb0b077cb0b3c3dfe1558ea",
    "server/course360NativePlayerPreview.test.tsx": "49de28227504f966f61fbbfa1be80ce64fe8acf5fa4f0aef47e73ce36da3775a",
    "server/course360NativeQuizReviewPanel.test.tsx": "b11be8d1b272c46c9caa95190e5d5140a7923a8b7bf8b68fc876e6acf644760f",
    "server/course360NativeQuizReviewProcedures.ts": "0120269c519bc8718e27bc901f0f52d631670a4cb2f4273765efd2430c80277e",
    "server/course360NativeQuizReviewRuntime.test.ts": "87b546d4c96f9db4151ed31776bd2ddbee7a3ca22e0ac85ec35af0e9680b548b",
    "server/course360NextCapabilityIntegration.test.tsx": "1e439cc8b80c593d03e47fcc5a7b7c4e290fcb0542d7a6b6e4e4a6f027b4fb62",
    "server/course360NextCapabilityIntegrationRouters.test.ts": "10b9ea266aa25f3a61169784f2805cee90aef954201a536bf1a448184441c7f6",
    "server/course360SchoolStripeWebhook.test.ts": "8f82a1e49db70b8815a7074e58da3c9f31aeef2185861ca07120934db0ad9159",
    "server/course360SchoolStripeWebhook.ts": "86e3e51b9cec303d772c6b73d02fb2f1987f0b55bbecb7d36e3be44dac6387a2",
    "server/course360StripeClientIntegration.test.ts": "09de82c2d0906568483fc6e3d95973bd994af95849e3421819b72201e10c64e7",
    "server/course360StudioCaptureContracts.test.ts": "15adf8eae12e84c2d4ef407f1ffc11736da8dfc505c9d6de50c98f72cd78120d",
    "server/course360StudioCaptureFakes.ts": "99f7fe86af36e8b2bb2b15c13aeb895c60c63163ebb6af8749c038f278d6dda7",
    "server/course360StudioCaptureUi.test.tsx": "486815baaac4b7f41e5bebc0030deb96d04088ccb8a6b7d64c78db21c2d2a1aa",
    "server/course360UpgradeSurface.test.ts": "4164248d2178772515e9a3dc5aa06c8591a77e917af132eecdebfcbe7c43b520",
    "server/course360WebhookLifecycleRepair.test.ts": "9e0582010acc3eed33603d1b12b4fb5bac91e45824d1b2a53cf75d39f7b4d173",
    "server/courseBoundQuizResults.test.ts": "b4a72381931f11b2f48d7eb8f716cfbc3046df8ac647bf28d887b7a5cb40a4e4",
    "server/courseBuilderDomainGuidance.test.ts": "2378efd8a3eb6254a51a467d497ad27c948cb240a2a5114ecbece139751283dd",
    "server/courseParticipantEmailHandoff.test.ts": "fcc0a83744fa7cd038056764233f16ae931122eb889e53ee948c52f24d245ac3",
    "server/courseParticipantExport.test.ts": "63d486d93a5dd35a159f5e08e7e0a8ae4b1723ba18fd21373c5475bab30952ca",
    "server/coursePlayerDeliveryScope.test.ts": "e2e6033d26388549e19887bb17d3ff13099ae60f3bc2be05810d315ec0a8ba75",
    "server/coursePlayerInlineSurveyRestore.test.ts": "3aae9f330ae12bb16507d18ef3c1e8884eb0f8421f8d9d7a8268787a4aeaeddd",
    "server/coursePlayerLessonIconVisibility.test.ts": "0a15190b7d53de28c38b4113832125d499fd738c1c01b1d0d73e063e58ca03e8",
    "server/coursePlayerProgressDisplay.test.ts": "c64f6be8a9415d08f1e5386922e6136a810d526d2f76cfe42983cb714ca4ed56",
    "server/coursePlayerSequentialProgression.test.ts": "039a1373626d721bc8fd4400cc324bff58fb8d23ee8369e98bdfa0f1a5aa2971",
    "server/coursePlayerWelcome.test.ts": "906c187316ed417c0e4c41c87d23150b03d0c17f43c8304d72764f2f9a252316",
    "server/courseThemeInheritance.test.ts": "6b3df02079157459df1989fc0f31268700054b6a7777e4031c4cbcde74387967",
    "server/courseVisibilityEntitlement.test.ts": "e87836f68dfbf25b499462d86d52fb6ddcd25d084698d17a6ad6c502c2c8388f",
    "server/courseVisibilityScope.test.ts": "14bd721b42816ed5e093d15d3543c13f01afcee4bc02eb0abece583c7feb5695",
    "server/customAuthDomain.test.ts": "82b71e9ec514a942082147a99310485df40289904cdb24b70a17b7a274ec74da",
    "server/customAuthRouter.ts": "bc01265c175924a612421ff6faa63a8625874c6c8f1e755a3d8909bb48b02a15",
    "server/customPageTenantScope.test.ts": "cab812a33ab0dc32fb9de110335069c38a95df79aab8d511d68a4d1e692b06ca",
    "server/customVideoPlayer.test.ts": "c353897c8df3127d0c1b2ad22f0451628c7c767d24021bd0b7c980f51d20b3f4",
    "server/customerAccountBilling.regression.test.ts": "34b7d4e2660ac87739bceed942ac63011db35b7895e645c10621e1e9867d80ea",
    "server/db.ts": "494f20092c134529b0a1801a9368e8c240a1e71d3bed8509444495e2a90c6eb7",
    "server/digitalBundleCheckoutOrgUrl.test.ts": "9df4d779c819bd3039d889ad1f19478f4ee6f8bc9abfb8ad3b172289fffa3dcd",
    "server/digitalDownloadRoutes.ts": "5c0c71c874a73fc3026ae92dead9319fe1b29b618b41796b8f074da37dff7eb2",
    "server/emailAuthRouterQuarantine.test.ts": "c52d261bfd3c249714032087678160ddc1d6ad103a0b4d94e3a3a8a430782f22",
    "server/emailCampaignAbTestEntitlement.test.ts": "97de18b2e7acfeb368d3ef5a4beb90e4bbeb15c4ee0b425106e3ec080921e202",
    "server/emailCampaignActiveCourseAudience.test.ts": "81f5d7cb3dc30b670293bd1ad6a1f9a2ee4072e2d84eb4321a9feab2ea27061d",
    "server/emailCampaignAdvancedAudience.test.ts": "9004c77fc1533e082bfd7817e2f06bb1126c299400e2b32f1e21d50733e6d9ba",
    "server/emailCampaignAudienceNoBrand.test.ts": "417e256144416a2459290812d8a83faf5168d4698ee9f40c9266de67f18e3791",
    "server/emailCampaignBrandingScope.test.ts": "e53e0179c004bfe0dd1d524c7ed34b382ce66b2e7332c82f2f174a23695ae343",
    "server/emailCampaignEditorHydration.test.ts": "fe3c360baa714c8c60f0a68b19f1597e9abaada1f5b6a77d75f05e23456ae6f1",
    "server/emailCampaignExtendedAudienceScope.test.ts": "17cd4cf2df57338ec2dfd7253337969b118803ff3ca6bab630661bed03cf4937",
    "server/emailCampaignLayout.test.ts": "ec7bdac346a0da5858eec49b4fe6eda9b2a8f6ccdd12dd64af6e0bc33b82fb02",
    "server/emailCampaignListEngagementAudience.test.ts": "b8c728633990e0bf74ffd9c39591f27ee9878f40c519a9638fb5f5ec265ad346",
    "server/emailCampaignOrgScope.test.ts": "44901b61b10d210698631b25e66769539dbf47b40d3e5863f10aa15a852fc670",
    "server/emailCampaignPromotionContext.test.ts": "5aec4136685457c8bba1e6abf7fe6a58fb692533ff53829561b1912d19d7d9e1",
    "server/emailCampaignReschedule.test.ts": "0407cfbdcf7a1cc6ad5376d6990bbfa34f0296e77a6d56e14b4be1874f106ecb",
    "server/emailCampaignScheduleTimezone.test.ts": "65ce0dc8b99caebecee3077d586a62138c03bbb9a33e4f1d99c795477687bc37",
    "server/emailCampaignTestSend.test.ts": "cbf0116a1ae97e26839dfc8844af556e903051c40d2899d0226b9473779f4920",
    "server/emailCampaignTrackingDomain.test.ts": "3057e0c5572b63cf9caae91703b332300ff96c638d07a9461efbab462ff35067",
    "server/emailCampaignsRouter.ts": "eefb7b1223a868f60a701279975a5abd332abf50bafe85db42ccd98725e904ea",
    "server/emailPromo.test.ts": "f891cba33a18f289444bcb216d6f047be04b9097452df21195dea0e34055cc90",
    "server/emailRichTextHtml.test.ts": "8cdc5ca8cf0d1ba5f205d36385520f408c7ad3270da08b92ccd57015fdef4cd9",
    "server/emailTemplates.ts": "ba075bc22d27457243acff1b5150e598e79b877d538ac1f96ab133b851b77d68",
    "server/emailTemplatesCourse360.test.ts": "d14e4204d173bf00fdfab425520fd37924155fce4a273bb664adca580ab1373f",
    "server/emailTracking.test.ts": "12169f10d4e047b2e9cd084c281d0b84079dc56f0017fb8c340b64fc964d2672",
    "server/emailWorkflowResourceScope.test.ts": "e81fc2df4fd2b8b1f63823079080601ecbaf6eac6f3ed07591c6ea744623eb2f",
    "server/emailWorkflowTriggerIntegration.test.ts": "68f1f65adc4ab1e306ec18cbc73311fb39c53d7be3593f11b16093a3b5407167",
    "server/emailWorkflowWorkspaceScope.test.ts": "d545bcf5bdd8e8c42315e4fb1abc43dc2489aea7899f0b0b078c66a17a93639e",
    "server/embedToken.ts": "609160fc33a9c3cc2db4e10496fdb613025c939bed6b6fe2dc447550dfc91884",
    "server/embeddedCheckoutBrandExclusion.test.ts": "2d400af1344d64587765e9c338e2b48df6f3827c8320584f465e00698b130d1d",
    "server/embeddedCheckoutFreeOrder.test.ts": "805895a60f2d0398e7ad89a996d4bcd185bc7fcd878b615b3dd0415266d37cd5",
    "server/embeddedCheckoutRouter.ts": "f3775b7e5e80fb84994b89bcb78195dfdff371c9f2d57396e8ae45d91cd980c5",
    "server/embeddedCheckoutWebhook.ts": "d5aa94c7a7b36afce965a620ae56004c7ad40609fad2fab2fe8b61ccde6f7a7b",
    "server/emojiEmailCampaign.test.ts": "edf2388450f131ace8cdc5c1e53351c59c13bf12708b5c9eb68553bc9035e1ba",
    "server/enrollmentEmailBranding.test.ts": "c48932e4f4d53e7c1149ea22d9db9a94451507370204ab6af75d09cbce5baa4c",
    "server/featureAlignment.test.ts": "936eae990f56ddee46b8b94b3b1adf0fd8b1529cd98a7ca9921565aff6d7c94b",
    "server/fixtures/course360MobileEditorInverse.json": "bfa5c059d724dbc91e848b7910250600675b43450b47d35a10b244f2776b9190",
    "server/fixtures/course360MobileSyncInverse.json": "deca2aea10d4c6da89f1986485ee3e73cb870203965cd995846241dfb7bf06c7",
    "server/formBuilder.time.test.ts": "ba861286c7d32e268e4dec66c81ce4c4bff56ddec032b79b14032c15dc602a6c",
    "server/formEditor.test.ts": "2772772a3c6e5da8b1d12831fe7504edcb2818738090c945525aa6fb560823f6",
    "server/forms.sync.test.ts": "6384d8bd9791d6e3da0918e9ccf04f188681fcc8b01246fb2ccd5bf9414d849f",
    "server/formsRouter.ts": "8116ecebd922458df6bf550c6ea87fbcff067e3df16429ed3cbe98ced2f9733c",
    "server/freePreviewOrgUrl.test.ts": "1ea01b36bfe1fd999d2c6e6fed1cc35d18814aa633cb438dd42216e19a919c9d",
    "server/funnelCheckoutOrgUrl.test.ts": "92a5cfa942ab5dcacb0cac40b0f4b75cfc2ed2d3ab7a28ef79e2769835c7467e",
    "server/funnelDb.ts": "b66984f949b9365cf7e8bb769bf6d278f500f6f5f0be2e16c6777b8300227b82",
    "server/funnels.test.ts": "d0b17b879d933068dc1219365cc36220267846a50cd82d857a0e5733793c4891",
    "server/generalFormBuilderCourse360Domain.test.ts": "0b6d19227ab3d446746bb7ecb83220094f545ddee9d7ac4db165a6212d6481c3",
    "server/imageComparisonQuestion.test.ts": "cc9d5d567ba3889fa23a0fd47f0ea74617f200441f89af6c1c90f1a64314b3dc",
    "server/imageLabelingQuestion.test.ts": "5bd04528c33912af61e971a15a476a2f832323cb01fffb4eaed7fc089dc6d496",
    "server/individualDownloadCheckoutOrgUrl.test.ts": "42e2650aa343fa6a298307f2c21cd7393c6dfedda731471e45104375f8cc350f",
    "server/inlineLessonCmeSurvey.test.ts": "9db3c90c2f1444f7fbf0923801b604599f64a2589850798b656792d1a447ec54",
    "server/inlineLessonFlashcardResults.test.ts": "3137aa4fa013177f424d3fb6e52e27c909bceff3b3792877bb0e0216e5e2a7c7",
    "server/inlineLessonQuizFlow.test.ts": "bf2c5d1ea466dbd25e9d991175e81d8e8eb188e30a6c8e7408d0c57cd577d3b7",
    "server/inlineLessonQuizPersistence.test.ts": "f64b717b8077de8448dfa96e122a4bf298140a039a7b1e3d2289a5731c1a70d5",
    "server/inlineLessonRequiredQuizCompletion.test.ts": "83f5bc0c5d813556dc3157b6e61e199525ae8668e28fec6514055cc14539a5bb",
    "server/interactiveQuiz.test.ts": "2ea98b0ab2b35ea21a345f64b15b48e9373b12106a6372ded48fec4775f8be4e",
    "server/invoiceRouter.test.ts": "1d27cb3c6a0df7113cf36d5a16024c531ff0808a6ddf01994f8c75a5b88b4b8f",
    "server/jobs/sharingMonitor.ts": "edecf861e34e82c9ad38864dfaee7198f1892cb96824b36634f2c3555ae82535",
    "server/kajabi.ts": "44743e1acf606fe67f05ec061b420e1d75c16b4a62904c0a57f9ffca025c2a6d",
    "server/landingCheckoutTemplateDollarDefaults.test.ts": "c21a001f1dc469ac00d43d875bfc6a48f83e497490ae0d0399608cdb4b657951",
    "server/landingPagePersistenceScope.test.ts": "28f6d4d68dfbc15cab5cc85b5beee69695250a06b39c6474e37935a8c52a3024",
    "server/latestUltrasoundPort.test.ts": "7805df93eb1213b804b1caf7261f991882220d33d90dfef9490dfd9e26a4662f",
    "server/learnerEnrollmentPrivacy.test.ts": "1d4af1346a7d5f966ef4554715ec34db22e49cfa8f2983a11ac33ef848a7d550",
    "server/learnerPrivateDataScope.test.ts": "0d202d21f28990632e12e3f4ef413d06d527d14699493fcc93ecd94f666aebe6",
    "server/legacyBundleScope.test.ts": "07798bfd0202a2223eddcfcd328745c5aa4e1e595c591b076071b66428374f17",
    "server/legacyCategoryGroupScope.test.ts": "ff2d5003d02d37e03cfa4f9dc770ba12eb4c5fd89ae26f093a2d4096397e7ff3",
    "server/legacyCourseMemberAdminScope.test.ts": "1439cce24cbdcbc644c38d58fb7de258bffff0267aab5cad3791c53dc533f629",
    "server/legacyDiscussionAssignmentScope.test.ts": "3cb771d2d159e6cf853d4ac78d70d1eed83134f2e6197316adaaa06b39e78845",
    "server/legacyFlashcardScope.test.ts": "b0c4ffd7dcde6a19510b597bbf750b9887e39a56046fc8070c9e9a3c9bfdb456",
    "server/legacyLearnerDashboardScope.test.ts": "e86c0d416c15c30c9d3de92511143412045a9154e23bad64882ccad92d0390ac",
    "server/legacyLearnerNotesBookmarksScope.test.ts": "402237744f5b9b2ea512c7d8e95337ac5d730f5fb2fbc5fd7f83bbcc5e128232",
    "server/legacyLearnerPlayerScope.test.ts": "4f4733901cd3f9db91c17862486f1c026edaba969669e4bcd567d5f1cee2a217",
    "server/legacyMediaLibraryScope.test.ts": "b74e85d62de14292077ea45ee939941c8390e9b25de25aa114fdbb8e72b152bf",
    "server/legacyMemberManagement.test.ts": "f78369f546b032edb646d5c6d48bd6531dc1ea64f0d3d744632790e142a8ce59",
    "server/legacyMembershipScope.test.ts": "a8ece04a5670e80491cb25f30c33c2c6d6d5bfd71632993279c693646ce01bdc",
    "server/legacyOperationalSalesScope.test.ts": "1cb270e680daf9b3390aa0281829bac9bde3878a0db135579b8bf38037a8a293",
    "server/legacyWebinarScope.test.ts": "1d540d2f6d24116b1ad5cbca3f9c8be34c487d37842d04490b2922ce6d78a5b3",
    "server/lessonFlashcardGroupDraws.test.ts": "480954d45a6627102d7a0b3e30473faf928d55709c58ee251f7f85533e475656",
    "server/lessonFlashcardQuestionBankSync.test.ts": "b0272bac88e3b55b4b0520670223951335555837440c8b4adfa4ee5586d58248",
    "server/lessonProgressConcurrency.test.ts": "4465f82dfd56446ac1d550200284d8fc07543f8aa5135c9be7895cbe4480f3c0",
    "server/lessonTemplatePort.test.ts": "a9620012cb06df325474d8ab6793eb6b00ec099a02c70ff0df365e393ef0301a",
    "server/lib/accreditationFormSuccessModulesDb.ts": "6e79b59c8b3a9c1c63c75ebcd91a2aee122f1c27f080a8330434b75c98badc2f",
    "server/lib/aiCourseGeneratorEntitlement.ts": "8ac6b05c85a6a06f2085d53a0e3b2353f63359e724e93bbab336fc5a680a3554",
    "server/lib/aiCourseVisuals.ts": "1ac48b377b03d33540cde0e99b156f329b27b3d5907d16556c7dbca63ca4a717",
    "server/lib/aiLessonContent.ts": "1ec3b001ecf7f3eb8ed9c5d601bb22954f34bfa36669fa2ce9d56493885509a5",
    "server/lib/aiSourceFile.ts": "03dbb0cd584a38ae63316f64804cbac6e2f580db6f8a5f51ebd24b36c2106f87",
    "server/lib/blueprintInstallationService.ts": "5c4c93ca420ab957ee635ed3cefa5f393d550be41aecf53aa1c6a78b433b40e9",
    "server/lib/campaignUnsubscribe.ts": "6027b6f249e8634072b5d0cc1a86082ac60318bb88afb1a94b9682d393d79a9a",
    "server/lib/canonicalCourse360Domain.ts": "eaa0ee30fca9e605223a4292b9c4676aeb4b729f713d9297ac3ef8f30c6896e2",
    "server/lib/certificateEmail.ts": "5a6c3a322701aa25c68616651eef5c217ee803ca033237d7d49b2a07bf963e1c",
    "server/lib/certificateGenerator.ts": "de240ad1e7f982fe59f727979adbac7d2bcad30c3c76135222a52348a33ce400",
    "server/lib/certificatePdfOverlay.ts": "5b60e0c161b0b32ae1d7a0696e07afc238fbb69a206aab3fa0ba0f27428da7f9",
    "server/lib/checkoutPricing.ts": "3fa108a3acb5de802f88f3613182b658c79815490ed63748097fbc0e95008596",
    "server/lib/cohortGroupScope.ts": "db51b62b492a2c1d9126df480c12a56c4cb7bbd8f25e2b3efb2fd5fa2a47e719",
    "server/lib/cohortRecurrence.ts": "c47bdcd6e9fcad17218be57822194150cc511c9a726db7077d0b2aeb49c5f5ea",
    "server/lib/cohortResources.ts": "b81c56255cd8be709d3ea13e289d735bec2339cbc48af6d1d0a591c404e154e4",
    "server/lib/communityAutoJoin.ts": "b7b2d923c00499c2bdfc3bf8b8f8cce5c38b1aee8cad123f0f10963333f88886",
    "server/lib/contactIdentity.ts": "23099ddabf30fdd8455d44b5e240d150bea8b7e2360aa5b6b375b9bf50986489",
    "server/lib/couponTargeting.ts": "5f96b7f9b6760a6599653af2597615a4ecf28e24373d375190ac725bbb8b78db",
    "server/lib/course360AiCoursePreview.ts": "3d888aaf2dea7df182325469a19da9bb3b7922d71ec907b65609df4e551d4079",
    "server/lib/course360AiCourseSource.ts": "373fbb204697875e868b9fbd21aa4d1be607833e2cb61089cd409a3bc653a1d5",
    "server/lib/course360AiCourseSourceMessage.ts": "2022a4ee376df2473b03522e47e6a0dee262d7aed2c932a8067c3051ff834d53",
    "server/lib/course360AiCourseStructure.ts": "e78b9a34595c8ce2ab49c8d94d444a1d9d0f3930245795c121d140f07f013773",
    "server/lib/course360AiIntegrationDraft.ts": "201359f8323f679ce68de66c4009ed5aadc4a7a9e8dbbbe70eae29dece7aa4d3",
    "server/lib/course360AiIntegrationScope.ts": "b6683a63568455a38c83613f5cbfbdf040014ca4e0676eb020d9360b5df558d6",
    "server/lib/course360AiProviderConfig.ts": "8ad9934a9d3fa6aa91b52a09b3e23a60b23084457ed5e48a5011cce8f2378dbe",
    "server/lib/course360AiProviderError.ts": "6e1de0c2e897e4290e109de645abae3472ff092e93cbe0ad1c1e00059aa0d6ae",
    "server/lib/course360AiSourceMetadata.ts": "35f44154e087dc6bd8802bfd41171aba1a6cdf17e7e14106fb1684125cd93804",
    "server/lib/course360AiSourceProvider.ts": "1f46b891afb2d120272c86d45b0a79d15eb378fe082c2d7be8e8f8e5f6b26765",
    "server/lib/course360AppCapabilities.test.ts": "42600bd4f97b497d17379dc9974f6ee93095f72cb0945eb51c9cf108b237f1cf",
    "server/lib/course360AppCapabilities.ts": "6d14073ae4d5a47a34e4dbe9719242fe0090b52473815b5beea0ad988ac60875",
    "server/lib/course360BuilderNativeFunnelPicker.ts": "511cee0bbd213f16ab19f0ba7290863a225b9b0f1fd03909a01d7610db2185ed",
    "server/lib/course360BuilderSchoolScope.ts": "e8528cc604ac7d2af9db57cd54fe31f9779a07db68e2b308f6b3cca53b558d3d",
    "server/lib/course360BuilderTemplateOwnership.ts": "dc981b16ba40497b1290c8f135e231da252f256ec668147e1bcb8f11c6a71e5b",
    "server/lib/course360CheckoutConsent.ts": "8701418447968358319fc3583f520e181e225ebc029abac82fb079fbda2218ae",
    "server/lib/course360CrossToolCatalog.ts": "3b0af2d34ab8ba4996596055438cdbc28e673da11165fa0ee86af34a6534e188",
    "server/lib/course360CrossToolFulfillment.ts": "f6ee08ce406af7dd4f87e30cb4b1e7895ec9ee5d25975aeaefd831ef2c19bf53",
    "server/lib/course360CrossToolOnboardingReadiness.ts": "e284c61d2222341c67d6261300503d7389d22c04cdf06b62bfbcad37e9812d8e",
    "server/lib/course360CrossToolOverlap.ts": "a82b734cd629d02d146fe757ab25242b514938cd194e63dfa6259ed84ffe411a",
    "server/lib/course360CrossToolVerifiedCatalog.ts": "787168229dec59ad6087d8d39d5991f3ec0e6791b5bf86e490ae8aa1d5780fca",
    "server/lib/course360HostedCheckout.test.ts": "c2c54aeb141ada4cc042207074449b95507bb7251de956b98941d96b208dd04c",
    "server/lib/course360HostedCheckout.ts": "6c7f6130a0f8dbaee12ce824a56264205b491b1703c0966e0deba04705a650b2",
    "server/lib/course360HostedCheckoutEntitlements.ts": "4b58b62361a3ca23a16e622a0159a50fb188086fda5b4de7017cc01fb9b38ac5",
    "server/lib/course360HostedCheckoutLifecycle.ts": "5fea9ebaac17f2d98d1287a9fa85da689fb4925bc26c40bae9b4d160282c2276",
    "server/lib/course360HostedCheckoutReconciliation.ts": "81c24b6c914d7ebc5fe68a3b2907ef9be31071e044cbd4eeb2766c983e7cd1b4",
    "server/lib/course360HostedCheckoutTables.ts": "a1836c904f9e3c0504da09988e30915d594a1e1c3972fd7913fed2aeba1f454a",
    "server/lib/course360HostedCheckoutTestDb.ts": "74823c284e97f99d069a7d0983154dffae4d7b9801c4d212b9e44db4141d58c7",
    "server/lib/course360LaunchAuth.test.ts": "ede0a98136ea6ef833583b8a68a757236053575c5967c804e0545a49ec0c2f12",
    "server/lib/course360LaunchAuth.ts": "969efb8a874cc0815c7bfdaec3432a1e6649e3c47fee3886fec00c44d1d99524",
    "server/lib/course360LaunchAuth.vitest.config.ts": "ae945f9d53c07af3ca75ecb09ca883e4643c0ca7944a691ce23d8bb806290164",
    "server/lib/course360LaunchAuthRouter.test.ts": "80efc1ddc4b0b2749abbcb283dae2f46f22f20ab4ff191fccfaacff30f9ffb52",
    "server/lib/course360LaunchAuthScaffold.test.ts": "00d7c2c15917708507ab725420ed9c6859d1af0a1752b4e4ec55b87cfca5fbe9",
    "server/lib/course360LaunchAuthSecurity.ts": "2ecac390de4e586c17ef0b6d6b2420f1bb594bbd1c4f78a4b0f16f084bb8732f",
    "server/lib/course360LaunchAuthSigned.ts": "2ec81bb6cfc8c0950e09391e1cd5da3f91d15e0d1712d924082bd1574cd412c7",
    "server/lib/course360LaunchAuthTables.ts": "5a2568e6fa4a9bcdd69f46de15fb4f2b5cf48e01c13b4c88d46079e4f341bd70",
    "server/lib/course360LaunchAuthTestDb.ts": "6e1f504306885fe370d181644c6565f7014711b2e13c2f89b882a60cd997f3ed",
    "server/lib/course360LaunchContinuationConsentAuthority.ts": "99fab1e669078473019ad42a2449f86d6fe71e9c6ec3ff37646919d29e4034fb",
    "server/lib/course360LaunchContinuationDigitalBundleAuthority.ts": "4b800e1ed9dd83879d404311996f4592ff849518002817f507d2fa181227cd22",
    "server/lib/course360LaunchContinuationDigitalBundleCheckout.ts": "7027ab9d0e9c1dc22d3450f1e207a1cc6555b142c76534751a69977ea2d5c020",
    "server/lib/course360LaunchContinuationDigitalBundleFulfillment.ts": "6829c636bd87f90601f1e6ee4c8060b4099cc8219702df172a03f753b62b65cd",
    "server/lib/course360LaunchContinuationDigitalBundleProvider.ts": "50a8f304032c1fabf78e6ff95a3c6786572862513d0fa60640436902e40f4638",
    "server/lib/course360LaunchContinuationDigitalBundleTables.ts": "9f537b0432148ac64f0a9fe1d41e27976744a91731c9d64ab9eabc4631c06797",
    "server/lib/course360LaunchContinuationDigitalBundleTestDb.ts": "f3a87a49618a1418e998f2af2f4e95582a5f4e537e152e937305bb721d1194e9",
    "server/lib/course360LaunchContinuationDownloadRoute.ts": "c611e094a37bd28454cf32d4b3ee56739bc127d8e688872a1a47b6e8d06acaa3",
    "server/lib/course360LaunchContinuationGuest.ts": "f81c2383dde466e220289206f89ed56e41b85338fe8745981671b5551bcba205",
    "server/lib/course360LaunchContinuationGuestBinding.ts": "fa433f51dd61e440b6c989ca5a03f45be0507e7ac7d1a75aca949d490e4814b5",
    "server/lib/course360LaunchContinuationGuestCheckout.ts": "35808a67e50850fd5417ab5e8ea6960738fd8fbcbee747c80ed806e00c84314d",
    "server/lib/course360LaunchContinuationGuestDownload.ts": "853b5ecb11991c0e72da032b737be7fe48cb4b9e71698ec78b934b18692cf1ae",
    "server/lib/course360LaunchContinuationGuestProcedures.ts": "6d8480f0af7d77b1d80fd2ae33c1e85213ca2615d83c657c1c4474a3da81d11d",
    "server/lib/course360LaunchContinuationGuestRecovery.ts": "0cb443da6d093417141f7f7995bf89aca1a5cca6cfd0a1082c356c63ccb66bb4",
    "server/lib/course360LaunchContinuationGuestRequest.ts": "aa928fe5f5cc528295c98ff396ce6c189f87a7825b7b141c67e621661c039c81",
    "server/lib/course360LaunchContinuationGuestTables.ts": "e56ad0b58915f264e8c9e3afa6591da2a1d3ae5e1874cb780245dcfef8611944",
    "server/lib/course360LaunchContinuationGuestTestDb.ts": "a3d5e4d8fdb2074dcf787668b4e5603ae573e954b6280697fc394aefc4c5794c",
    "server/lib/course360LaunchContinuationIdentityWriters.ts": "b9a1aa6c671e0beb0b4553d734b9615a89200af3a0e4bc1b422c194af75e650a",
    "server/lib/course360LaunchContinuationInbox.ts": "aa6e2348439400f721471cab683caf90958a926e1698b348abf290189e2f1b8e",
    "server/lib/course360LaunchContinuationInboxTables.ts": "7bd82a6a63725f5e9cc531b01fa72cf52f069741bdc078468a2fa29828933c8b",
    "server/lib/course360LaunchCorrectiveCommerce.ts": "4ee814958d72adf2933f761e414bfa72a7c74d34fd90cceec26b149bfb40ec01",
    "server/lib/course360LaunchCorrectiveLegacyFields.ts": "b433d2c257653857fbc3073e07d745db724c325419a96ed43226752b060dcc8a",
    "server/lib/course360LaunchCorrectiveQuestionBank.ts": "f3728dafca79bad048c97624073cb17f2adced9bef3acd7f0e7cc1a2c0f9f45c",
    "server/lib/course360LaunchCorrectiveSecurity.ts": "00765dd12ae3cc22b2b4f485c8ae0471d9e5deb50cb13da73bc4ebe05a2e83a0",
    "server/lib/course360LaunchLms.ts": "14d06e04f6b7d25efab35b7e356df71ee2fbaa31fdcb727aee01c824dae626d4",
    "server/lib/course360LaunchOnboarding.ts": "72889a6092e6d353ff84e35b842363b2bc0eba7c22066d46aecb080eda5c4a54",
    "server/lib/course360LaunchOnboardingCatalog.ts": "ff9db676e6d63b215518722fc2c912416eab1c83b133960380b0853ce4c88f36",
    "server/lib/course360LaunchOnboardingDisclosure.ts": "e8eca4d1762bd97db1751af5c1117e8bee8878145653db2dc41232b03676d6de",
    "server/lib/course360LaunchOnboardingRecovery.ts": "1e6cfc3f3bad47efd464d99a6ece00bf67bdec5cd2d62fd9780bc9c73d15ea64",
    "server/lib/course360LaunchOnboardingSetupToken.ts": "7b21de2bc92a7793eacf43265325149e7b0fcd8726619701f3e6f644da6f68f1",
    "server/lib/course360LaunchPaidToolsCapturePolicy.ts": "4f5c5f14c743741288212788622e14f429591c4c02afca74559b0a80fe7f1392",
    "server/lib/course360LaunchPaidToolsDelivery.ts": "c78fa89b5189b15894245ee512c6e5d59d67630f20a8fc87768321dc91ee0fc8",
    "server/lib/course360LaunchPaidToolsLicense.ts": "baa01e649ee7d689f22c0e9fe2ffab496735ee101518f4b4861d14dc4d9509a8",
    "server/lib/course360LaunchPaidToolsMarketing.ts": "640e1c844f6b01236f7d583a8c8a64fc5768e62043fa77b580a1020c81438267",
    "server/lib/course360LaunchReadiness.ts": "19a406599363ad8043c3009993e4a3e58b5279904efc4e40da051e3e4af3a239",
    "server/lib/course360LaunchReadinessJobs.ts": "313714ded828754a095d8ea4cc52da19de5f28a92773a378cbfa58ad286655c4",
    "server/lib/course360LaunchReadinessRecovery.ts": "ca4defbf28128f0f4f1050c68175dcf9a296a9638d397e1a0aa9bd44cf842168",
    "server/lib/course360LaunchReadinessRuntime.ts": "46236dd0730da567abfd41e287e05bd12e576003c96eccbee39a1f0f2584f409",
    "server/lib/course360LaunchReadinessSchema.ts": "ab2bb4b0b3fcb054c2fc639d8117648722d61e43044dd25b3309c6bff0aa40e3",
    "server/lib/course360LaunchRepairTables.ts": "e3d9aa30c661522f362b87179aa20a4eebfb1343912e96d3f0e0f7d3814f3cb5",
    "server/lib/course360LaunchSchoolCommerce.ts": "965a3fe314c56c21ed8be5e23d360e5e62e4fe7aff9426315abf9fe78e5f2457",
    "server/lib/course360LaunchSchoolCommerceDelivery.ts": "f3a6b9e3532eb1b58e2deeeda873cd7004b71bbc34a4bea8a98f5d1d510df2e7",
    "server/lib/course360LaunchSchoolCommerceDownload.ts": "c1302ca599b5a7f11536720af5b9a3d0ab9fa22f95aa11d25d1f8d34ece5c61b",
    "server/lib/course360LaunchSchoolCommerceGateway.ts": "7e534d088e934a4e092440127a1b069f0560c20a5dea42ebe46dc320a7cd0428",
    "server/lib/course360LaunchTenantInvitations.ts": "450f2586edb5f894e469e936d9308cf10f08db2ef2d8879f211c8ac89e7310f0",
    "server/lib/course360LaunchTenantSecurity.ts": "0576160faba440870a4eaa97fce2c9e3ac99821c79b16f0e812de2f6387c1281",
    "server/lib/course360NativeCompletionGate.ts": "e079f2f4e31a9a491bf5136fe5f6dc33e1d0115adf64faeaabdca443b40da8eb",
    "server/lib/course360NativeCourseQuizRuntime.ts": "4f130645bdf1b89750c00d39f31fbaf525f580edd112ed55a0734ab2664e519f",
    "server/lib/course360NativeMembershipRecurring.ts": "69fe7a9172574229c37118475463d1d48d1045b760bbe842b4b063d7d4d740a9",
    "server/lib/course360NativeQuizReviewRuntime.ts": "2dc2b76df4ff668b2be27e654f4338a53683bcb25a7d2986ac0a483984fc374f",
    "server/lib/course360PaymentBootstrap.test.ts": "124ec590c969caf6dc987340d519d3ad1ed35a90c2c8559aca2123023ce759c8",
    "server/lib/course360PaymentBootstrap.ts": "8dac40e73b5dce9b66cdbd39ea14261a9c7059575cc0d9fb3cf8a037fbe09574",
    "server/lib/course360PaymentIngress.test.ts": "2d2198c9ab3a398902f15f40c487c07a81538e5a001d81368c3cab439d4b6b70",
    "server/lib/course360PaymentLedger.test.ts": "fea86e7352ce403e8050b8676e7439238367b39dd008fdde259991804ab331d6",
    "server/lib/course360PaymentLedger.ts": "32861c34b326fd02044927eae320fdb9597389ecd61ad03b21ba4fbb28c281ae",
    "server/lib/course360PaymentTables.ts": "54173aa8aaafebc18705f6c9a362eae3f2558c21a3a6d86c9ecc7fbfb6542af2",
    "server/lib/course360SchoolStripeGateway.ts": "ba34fb318734e8a2db8a407472094960267a8bf340e0cb29d22a74f8b46dfd9e",
    "server/lib/course360StudioAi.test.ts": "8bd3129f9da9c9e7d5f9dd186a42218ef8f80843b7821da23242d3b059e60949",
    "server/lib/course360StudioAi.ts": "1d167fe213eda985cea139a0f2dd71365e0f7008b61a379b5d8a6c20b007444d",
    "server/lib/course360StudioIntelligence.ts": "6f05ef10e90537984e8fb3f510757d1d26e2af611ced29201a028c9003f6156c",
    "server/lib/course360StudioRender.test.ts": "12e966ff9b3ddd882ffea2eb3b890c2d39388ed2d1192348400eff571ff5cdb0",
    "server/lib/course360StudioRender.ts": "4ab2e29aeba11eac42861ec2514b6a3283608b4f5f82cf28769bcc5a7cc086e7",
    "server/lib/course360StudioRouter.test.ts": "bb7b1e3fbdc3d77f5f111c7ed37f13c021d111a23e17fc6c7b0fd66dbe085e9e",
    "server/lib/course360StudioStorage.test.ts": "b5fe3e2a4802d9538d661cf9e566839bba2d813a35fd5a1b5ef3cfd028bf1d0d",
    "server/lib/course360StudioStorage.ts": "5b1b8a259dfd8a97c3039509212e3a3a958670d449af55d1b82ea4ce55eeae6a",
    "server/lib/course360StudioTimeline.ts": "f3af9a700dfa479b1505c4ef7d2190d01f5645c1050a8a657f9585ed2035bc48",
    "server/lib/course360StudioUrlImport.test.ts": "35710864f8521bed10087f34877134e561a2cae4e96c732c3f8e434965d101d2",
    "server/lib/course360StudioUrlImport.ts": "56107f66d5066a5b6b4d67e7470c16c0175e495383c03e03506f0b9b2cb80b95",
    "server/lib/course360WebhookAppEntitlement.ts": "2011be3664def5b56ad65c0465a5d429d9a7be600770a40710cba9ae5f7d17e5",
    "server/lib/course360WebhookLifecycle.ts": "a8433cc206b148e357e78efe7715ca659d7b9eaba43acf388832ad514c3d798d",
    "server/lib/course360WebinarDuplication.ts": "abebcdd71c728a974c82d9c5e9ef3ff05afad8c04eafc37c4745cb16e1e62265",
    "server/lib/courseVisibility.ts": "0533a6c9c3dda98f6be8794c5dfc5bfb7bc7fe9ec22a421f550cfcd83c3af33d",
    "server/lib/courseVisibilityEntitlement.ts": "a8a5908453e9e9cf74b0cea419253ad234a28fbcaa689b2a3f5a27ffbdb86115",
    "server/lib/csvSafety.ts": "255cd3b4ba5adebe53e0ed3982f95d8ab070036875144ab7a7cfe940b3094868",
    "server/lib/customerAccountSubscriptions.ts": "a3cf200caabfc8d683d653243517443b8e26df98f024900a82f45baa7bcb93c7",
    "server/lib/customerSubscriptionBilling.ts": "2b7420c8db6bc1db50cbc0e1607293646272ba7e639c331e9c8001ddf53c519a",
    "server/lib/disclosurePdf.ts": "4df3c1cb8e36812d2ca2b626d7e4700098a16cfa8367f2833e8d2bf28d82d0fb",
    "server/lib/downloadAccess.ts": "9c4977557f9d332fc2f8fb18d9cbee078ca4428948c14c5949d365dcc71cd302",
    "server/lib/downloadStorageObject.ts": "e5cf1801ad352b0cda5c21d39b20c21a908beb9a9b31b27e53f1e45853f8b519",
    "server/lib/duplicatePaymentLog.ts": "8015c2a0caa51ef008d08d23afc7b98cccb4db2f73f7f7e5c398160a9e86ef57",
    "server/lib/emailCampaignAbTestEntitlement.ts": "ca7ab447e31ac37ae95e7b426fd7303cb4a05a937e4b5069bb37ee31efb9ad37",
    "server/lib/emailCampaignAudienceResolver.ts": "d5d55fef02ab673fb0e0f7afed559fd5dfbf94c513d55bc27fd18fc05f2491d8",
    "server/lib/emailCampaignPresentation.ts": "fde30a231e8f2dc7ba00121b1f71ef2ced2fe2fa836eb2d1feb17bc4a0e77f8b",
    "server/lib/emailCampaignTracking.ts": "ab0ad0eadd1d54110bf6a3b8a04105882a1cca7c4e165f1416d3d55fa9c4d8b3",
    "server/lib/emailListHelper.ts": "8120855554c32becb87c7a8a6ce16e4b4b79a42cbd31c91286c920b5a45c351d",
    "server/lib/emailLogger.ts": "e915e84cd302f1b9c60be1dd133c660b45e8c8dd50f72261afa296d69f416ef4",
    "server/lib/emailWorkflowEngine.ts": "96edcaf1ebcfd47d64d660566de273ce84d42728160a40061effb5f9cb574b2a",
    "server/lib/emailWorkflowUnsubscribe.ts": "d38bbb0114a1a44d6e5b18a05ee6fc601c080cdd5f0b2fe50095f915c275f3de",
    "server/lib/embeddedCheckoutFulfillment.ts": "0b4868f2f6ea67b689cd982b2c4b53bfb52f9a2b24010000b8bc9108879d425b",
    "server/lib/embeddedCheckoutNotifications.ts": "0a2889a3742284efdb91453427883953b11c0aca4bef02dcc6400beb4826c2fe",
    "server/lib/embeddedCheckoutSelection.ts": "c4189fd39e78813885fb05ce4a5381c5d930b23276ce21e61b3085e8a7a9a57b",
    "server/lib/embeddedCheckoutTables.sql": "d75f342399b6da761e865bd56297ef16a48c08c05978057db83069a8e4d59571",
    "server/lib/embeddedCheckoutTables.ts": "2eb5f2038d013fdf81d5e0eebbf58d35744b4bac4336dab51269e6f3cacc20f3",
    "server/lib/embeddedLearnerQuizAccess.test.ts": "a1379477860f0d1b69fcd150574eeeeb74e1589637db942c56af0430c534a7f0",
    "server/lib/embeddedLearnerQuizAccess.ts": "1c7416b1bb7277059605a5c24fa28ed71f97f3cf99145b966d133e9a9de28a3d",
    "server/lib/enrollmentAccess.ts": "e690a1b9a6499dad5c18af7e54f2eb572b8693bc31eab9f0133bb81b43c1014d",
    "server/lib/enrollmentEmail.ts": "8f40dac3122bdf0d3ad8ef40802c8983f81034136adcbec5fcecc9989a12d677",
    "server/lib/ensureInlineLessonQuizSchema.ts": "3721e0c27a0fa4412de64c54b54fdb1b980844eb852c66ddefb93436a43ed850",
    "server/lib/extractJson.ts": "b4a86fbcd971f1120bbc33d8c1100d319da410f83bd7daa157f158d8db45857c",
    "server/lib/formAccessGrant.ts": "af6eedc8e2cd8644ce8dc4217071ef272ecb79586c956bc074fbf18398b2f118",
    "server/lib/formAnalyticsEngine.ts": "2b1c9e3421114264ebca8f3e10ebf4c8d9bda7cc219f718668f68c86e1fcf59a",
    "server/lib/formEmbedDomainAllowlist.ts": "8033331eb2d922a2fe213aff9b2082d6f3804fc43a286617195e125868004017",
    "server/lib/formEmbedWidgetDb.ts": "08e4998040ca75392642fb42b705352c60a42c85592f03867a46371388ab5ee7",
    "server/lib/formHtmlExtractor.ts": "9be97cf345e6c63d26a10919579fbe409c76a9e737bfe5d0d79885de09a66da4",
    "server/lib/formStripeCheckout.ts": "950364081bfeaa5f2a7367c6268bcc5c7e6bd4cca478cdbc41bfc27d2418f970",
    "server/lib/formSuccessModulesDb.ts": "6b1c5f8fbabea1ebbc48325123534e6df5f05ad709998a76dfdbb00a181f038a",
    "server/lib/formSuccessRouting.ts": "1ec4dbd6ae6f9ddf6a60af94098e9a1a7c46d9fc61d36516753843c165e1151f",
    "server/lib/freePreviewUrl.ts": "d621bc94df7101abfed45b8855db918f71d30c8a57ba3b7fa459c4c4ebfce439",
    "server/lib/fulfillBookvaultOrder.ts": "b2b7cfe3090363307146e584a649ce1597a16c81803049b4dd15c3c99df8d8f2",
    "server/lib/fulfillPrintfulOrder.ts": "96819da4afb787f84e8d7885672bcbc8c5c99eb4aab416dc7425470c341267ec",
    "server/lib/fulfillPrintifyOrder.ts": "a262c42c4edf7b8808d8d54363594546a2dab82194dd112d30a4fc54f07b6df5",
    "server/lib/fulfillmentEngine.ts": "c0f1c48da00fdc4b1f5b098558d89e6617c9f879cbae1f7615cb4180bc03059e",
    "server/lib/funnel360Scope.ts": "63bc7c8035126079ef51c5cb07308d60ecdeb58cd20e86183e566f1612df8539",
    "server/lib/funnel360Tables.ts": "6a6f84a94f48e684ad15e66f73a90beff4155f43ad32837b89b60c10eb6ee3d3",
    "server/lib/funnelAiDraftStore.ts": "edd8a2d02e0da74199042dd142af426cc1394310def60e2ac39ec09343a6a753",
    "server/lib/funnelAiGeneration.ts": "3e941b9e60337339ffbf75aed6d995e81288600c28869ff28dc39576153a6d67",
    "server/lib/funnelBranchEngine.ts": "7a3c3398388d2f9c44ec8fa38508c4b54a4b394611830cc1f5b8064f0a9c9960",
    "server/lib/generalFormActions.ts": "e8002e559ada2f3867aa901f6ac530a6a9661bab7f3936b7ce3a3314b60af3a6",
    "server/lib/googleDriveCme.ts": "62a7dbbd56edb9a947ef421c0359ee7fec6147d783cca76f2addd2011f65d83c",
    "server/lib/googleSheets.ts": "b27a68808c30d3733b11fbca017c6e0f05377be660b793998bf61fdd865b2d82",
    "server/lib/iSpringImageImporter.ts": "33059584e0b3c7e33dbd355c141ff68f53c995362426670b7d582267c1d2c515",
    "server/lib/iSpringQuizParser.ts": "0d398f9e66dce08727eed6eeff26d0bfe275fc4ca5c7e4df888a26bfb4b6f8bd",
    "server/lib/imageComparisonQuestion.ts": "bda4aa3c2fa0ef093f8addc48df89bf2401d958bdeb499bd0d77e465d587e341",
    "server/lib/imageLabelingQuestion.ts": "8a62c8eace4488f693abd8acf3dd63bedb2bea4d71a3158a1ff81528efde72cf",
    "server/lib/importPrintfulProduct.ts": "ab83da3aa376a8faa4708503718aa4755dc5695cd7de5d0213e785d79746595c",
    "server/lib/importPrintifyProduct.ts": "3c037615c24bebf8747523ac3746771260328a7672ce34944929dfdb657e5b7c",
    "server/lib/inlineLessonCmeSurvey.ts": "d29d6b48a5ceb92e2f01fd3da1274e2d3da621f7bb5adf1d0d1beab34c2b9389",
    "server/lib/inlineLessonFlashcards.ts": "a66cf5dbc1122f6ccc6c93e243fc1c3e0e342c6c531a24f38571f3fd3a29d039",
    "server/lib/landingEmbeddedResources.ts": "1f59094640ef6883afa13c572a77fbde78b6cdf788698b8b18645ec50eb29273",
    "server/lib/lessonFlashcardGroupDraws.ts": "cc00eaca77e2f80f303c5ed3077b91b9c9fe3ba82031f8dd234985f8c476858e",
    "server/lib/lessonQuizQuestionBankSync.ts": "fa8565f4d0416be5d60c95e5dd9230d772bb5298492b40a2b62890732315de9d",
    "server/lib/lmsCheckoutFulfillment.ts": "6399a493464b50a22ac42f56e7360fafc2086164c7b4c0dc4770ed36225acfd2",
    "server/lib/logAdminNotification.ts": "c2acd8f15798ecda592db61239288570d7f424af23cc7473cf3a6fbe4170ded5",
    "server/lib/mediaEmbedAccess.ts": "76e5bbd356519a17d5fcf573340024647c6478e4394739b7eeb5720e0c96731a",
    "server/lib/membershipFulfillment.ts": "bb78b5ff5bc7203316b9f40c4846389d5baeae9e658668abd4339e3f2cb1df71",
    "server/lib/mockExamEntitlement.ts": "3101fd05980c51ef83e64813834f1ee3a558427bceb77a8cf7e0ccec68af5341",
    "server/lib/orderBumpCheckout.ts": "2285c8e5714fd08f900738a5a0a880e593b8e72fdd81de5e4d06f86181464fbe",
    "server/lib/orgLinkInvitationUrl.ts": "df2b6ec1956c03d108fbbdd67a3dbc3aacf19102d501b309848aa9334f97662a",
    "server/lib/orgSubscriptionTrialDates.ts": "0a969fefb6e35914ba82fd50679cc282b12de8b79d08d767b4095a3ccb803db2",
    "server/lib/orgUrl.ts": "161621af5c159b0dddaff01b55893ee87025f7e1abd0a51059db9ff9a2694047",
    "server/lib/paymentDeploymentReadiness.ts": "d19defcf9d89b5747de6dada43e6ba028c95ff78323d329f5413f1a2a03dac0c",
    "server/lib/planAutoSync.ts": "a951606f10e4ee5e60d5fb1609e306a441304bc4fac1b81d2f57385fc36bda93",
    "server/lib/processRichTextHtml.ts": "8af932288a7c54ccc397a9f80af7c2f2a7fb8492c919dba7ce75e697f392aa1a",
    "server/lib/promoCodeHelper.ts": "513712b7dc898dc2873728fa8e3e9aed7b747c8babce20554a22a110a9bc0806",
    "server/lib/publicOrgRequestScope.ts": "5e0cb5a884fe2eced3cd27a3aa60161131f56103b00699085fb21b9d4281eaf4",
    "server/lib/publicQuizDeliveryScope.ts": "b544e01661f5ba6e1885f63e96eff6fd0bfb1efb0a26ae6ba48950cdaed4abcd",
    "server/lib/publicSourceUrl.ts": "63acc354be16f8f1c9191466c7ebfc03e0fa9f31764345d26fa8d3ffaa035ec9",
    "server/lib/questionBankFolderQueries.ts": "3d51a863df1db55a9c1c08ca090136310c465e7295752ac034acca6a7a597b55",
    "server/lib/questionOptionOrder.ts": "58362bb5f10aa245e0ad8a22a6fea0d0e03b6e1cb949e0bfe7d4ba0b96e9bcb9",
    "server/lib/quizBankActiveOrganization.ts": "0e37700335e70b58b3628d8a0602836ed57b8a893a6da894c75a92aee1a66972",
    "server/lib/quizFileQuestionBankImport.ts": "decdc2e781d3ec03940b3119ef61cf23e94f6e2ef76c608df0b4d673e5dfe46f",
    "server/lib/quizLearnerSelectedSchoolRuntime.ts": "e94c67dea13936e32183f99e776794bdf84ce6b015a1e1dde96275307c30c78c",
    "server/lib/quizNativeConfigRuntime.ts": "1878ef82fab513151945a4d0d4519930ce3d022cb9fa40a492ab73c766861480",
    "server/lib/quizNativeScormRuntime.ts": "10ee37b87421feb37376b1b74b028f950350aa073f1bd8933cd05d669c1e77fb",
    "server/lib/quizWidgetLaunch.ts": "9a98ce4ae09a43cab1c5a00057ce35b9ec8740c0d1fdad377819ba8b8aee8239",
    "server/lib/recordUserLogin.ts": "6bfc6b1096d2d4efaebe959d341ba250310a4864f41662d9f0b4edeec2c65069",
    "server/lib/resolveLessonFlashcardDeck.ts": "099554c5cf193b688a6cf22c45b41230201607b42c7e22f336eac69d839b922a",
    "server/lib/resolveSessionCookie.ts": "08e2debf7dc19a6d5d1171d67a13227240eb1ea89e049c50a3719f8c0353eec1",
    "server/lib/resolveUserFromSession.ts": "392c5696f93555f09dc7b3416b57a279b2b3c65a3195e551152f8723eb5fb6d0",
    "server/lib/richTextSanitizer.ts": "c93f3a8346b7361a3b37cb8cd288517f6e55cda98f757f4d8d48c064c51da24e",
    "server/lib/scormHealth.ts": "122976084d0aa9e7e0d7e88be18ebc7b4f3b3b38ab066d4086cd9de69a922b8d",
    "server/lib/scormHealthAlerts.ts": "2aa7c529a1ed229369bdfa9c37d9523769b0f2d064e0490bf35e37a4bbfb1975",
    "server/lib/scormPackage.ts": "cfd92705c4e3fa9e99e1599ed6f8a000f87608969c3f9f0f41a55d224ab4f5dd",
    "server/lib/scormR2Probe.ts": "2aa8a393bc7fcbf42e01f721cdeeba8c66e1055b20b1fc8153cb259e84ec906a",
    "server/lib/scormZipCache.ts": "dca4237a02b0a060f8ebf5eb29a01ee31a7765c9d11b82e3e10a89ba72758906",
    "server/lib/scormZipStream.ts": "d0e7a69daca7456d8c6c451cc25f1891d6d884e35067ac8944ebac8926ebc1e3",
    "server/lib/sendgridContacts.ts": "13bc4cb9dec760c10318560cc215a6e7720844f8ada793bfdb35f79f119ea2bf",
    "server/lib/sendgridSuppressions.ts": "fc20d50314de60f881e82d0d03e0e7adfa08adf004260b751cf6a0fa85039800",
    "server/lib/setAuthSessionCookies.ts": "62809348179a9b405149e8e50d01c9c124eab81b8f7685429b0a83143ab49466",
    "server/lib/sitePageTree.ts": "7700cb8cc61c851982468e82cb84a02e96097602898399e8c1cff7d2e437abc2",
    "server/lib/stripeClient.ts": "553dad6c4a661088f07672d4977967c064a4c434954e98403b0a683ce2e0a3a5",
    "server/llmResilience.test.ts": "0bce18b7fa7033756d3f9755ac7b7623e2f1a9ebb834ae1a6c132ee4ed87fa61",
    "server/lms.test.ts": "75ff7421840377560696501285831b3c329eec1236f514f02d2a6e4b0ccda898",
    "server/lmsAdminFlashcardGenerationScope.test.ts": "88efbc26fdf1b14930c90c90da69f177de9d4f0a4a17654ead9aadfe8dc44e39",
    "server/lmsCheckoutCouponScope.test.ts": "e8c955574c9deff6aa0bedf0af9faffebc0c8824e98704e04ee0d00b461f6882",
    "server/lmsCheckoutRouter.test.ts": "bcfff2bbcd7950cb1863ad0e510500b2dc76364a3ad4a16e8d36591efc07aa5a",
    "server/lmsCourseCheckoutOrgUrl.test.ts": "2e98ca0569fa5b00d187d204a0d17cdd0a65068a6c7312cfd709d682e116c032",
    "server/lmsDb.ts": "458226392f52c07b9736b389e8b9233fa4454ef2582553f59d941eb5661886d9",
    "server/lmsDbCopy.ts": "42eda30a25f7bebf5bc5a1992b80da8879cedd0d8f11fbde2e54e6eb7cc6a9c1",
    "server/lmsEnrollmentAdminCheckoutLinkOrgUrl.test.ts": "d14ad2262fe6c272625e4e4eb7fb150c238d1be94d90fdb640c16c4c35691b1e",
    "server/lmsFreePreview.test.ts": "1c4133134b630c16b7f3208eb15a8b0287596a8308ff5b74c61d016f19d502ed",
    "server/lmsInlineCmeSurveyAuthoring.test.ts": "c79e9b63134323aa1cc42f6b33ee8f0ab355b64b9214edda5d08d6400a7b66f5",
    "server/lmsInlineCmeSurveyRouter.test.ts": "a9a99a3dabf2cbe90c611d177d90a690547e536b6e7cc5a035c6e97cf986b02c",
    "server/lmsLandingAiSafety.test.ts": "19db1f354a70fac3e68b57dd670d6cba665adaf63231153d81ddb6d32b0d0fcd",
    "server/lmsRouter.ts": "0bf284e4ab052cd684652b4c79d953fdab03b5544a14e5d6c878e7e32913f593",
    "server/magicLink.test.ts": "8a0c5ecfef0e52b8a78d23e8dfc441bdded516f8e791a3a569064c65093763ba",
    "server/magicLinkRoute.test.ts": "bbbd92037eedfd3cbcddd03dfae1d61d12e107c808e44794d191dfa9fbe87ac7",
    "server/mediaDeliveryRoutes.ts": "711977bf299e862be59449fd962a59eeb706d70b4c35f1b6bc16acb4ed581bbd",
    "server/mediaReplace.test.ts": "f11a0bbb6ec9c9a1636bf98ddff3bd2b1de63d318277406cd6a857bb7f1fd78a",
    "server/mediaRepoDisplay.test.ts": "27f15fb2aa3eb8f592a256cdb82dd748a1bae0e228e9dae14224699a4368d20e",
    "server/mediaUploadActiveOrgScope.test.ts": "3a47d87c3efbce74cc2d962e36fb37bb38cb916011613e282ad1a38dc8521893",
    "server/mediaUploadRoutes.ts": "6dee53ba284bada18578bdd93d8291d29409de1d7be9017821998a60908cf3da",
    "server/memberBulkImportPasswordSetup.test.ts": "da9d2acc59f4611ad0a015ae3e966562a213acc52599746e10e9e6feff423bc8",
    "server/membersPageCourse360Branding.test.ts": "9497a6e8cafb295cdbab1668f8686a6d308ef739457eb2681212c7cbda1f37b0",
    "server/migrationImportCourse360Branding.test.ts": "b3dc9207d20680ece178ebbf5624c1e0b42e399d11e87bfa99a4149cdb27b05c",
    "server/mockExamActiveOrganization.test.ts": "a43d9478b0889f00782a005525144a8ec7b6b93f2491251e0cb9cebbfe268977",
    "server/mockExamDeliveryAuthorization.test.ts": "93dea004c27256eba7db95c916b481d291adf7af88b8c7aa904b0c74a9dd4d78",
    "server/mockExamEntitlement.test.ts": "d73a2c4506793892ef006dd628dea1b695e93d55ff54e581c6e2a9646cc9cdaa",
    "server/mockExamLearnerFlow.test.ts": "9492b701e490399266f677c95c4797da59b268bd4d6bca836734262bfeade738",
    "server/nativePhysicalCheckoutFulfillment.test.ts": "d9bc70057d264f8d911e6a8a659de131b56d84c20114ff0c31c0f4d0ccc1b1f2",
    "server/nativePhysicalCheckoutScope.test.ts": "a1c1058890a41b0088843c9633f3a583793a66abcbec1c78c8a9c188a495c023",
    "server/newsletterCampaignAudience.test.ts": "62f5e2678c2277772fbe5bfa53dab5c0db344e72d791ab62542697e20fd6e638",
    "server/noDedicatedTts.test.ts": "cd6c3d483420024563a3dba4a4f68d919127572b716e4a25cea6117adfe90efe",
    "server/orderBumps.test.ts": "fe8b1f3c79b7cef39b92baf26289b3a70af0642d9ab11b0e10971eec402c0c80",
    "server/orderBumpsDb.ts": "b17b0430e18098e8e908a34b8210cee5e8af1bf1dd86066bf44ec26e9c85d2b7",
    "server/orgAccountLifecycle.test.ts": "29ae6f5f67d0a39381e9666b7d975e0796cadaf4b0e3d81dfe8cc533749ca919",
    "server/orgAccountsScope.test.ts": "7d7d2f0ea50a6e7e5e5930b2817eac4ea84ce72df33c30cbcc699802d1a0d0ff",
    "server/orgLinkInvitationDomain.test.ts": "3139c19f04c6f2b517bb627b6c2538318f57527407a7bbb62c61c10fb3e40f27",
    "server/orgMerge.test.ts": "c52317202cc1f13450c933261f753cda7bb50db10865641e985d1d97cad6a09d",
    "server/organizationEmailActionScope.test.ts": "2a0bcbc74f89bee0fd32d018149ea342251209ea564b7a56f4051e05029937f2",
    "server/organizationTransactionalEmailRouting.test.ts": "2d6149c98af7235b20b7bdb233c7ffa1151c921a480e7748d8cd0958576aee2a",
    "server/pastClosedOfferingLifecycle.test.ts": "b20ba996f12e84c17aaf3e760f6d0ff2b40dfc20f93fc5b78147bceb55c7feba",
    "server/paymentDeploymentReadiness.test.ts": "5d16a474230dea4fcb3df21e4820d90915b10f8fcf1f5aeba5de57bc23b760a4",
    "server/physicalCheckoutOrgUrl.test.ts": "5de24f109d5bd1cc27bec4a5a0c045e1e069cc5d30360c5c987c6563a638e88d",
    "server/platformAdminCourse360Branding.test.ts": "4b09aff4422316b9a4e7d0dc72c297b62935194bc44676e4e5686d140196e996",
    "server/platformEmailWorkflowScope.test.ts": "58538639c666a48581fa8424a3484fec53ac0e38c790d4f8b6e3a174c3f9c758",
    "server/platformIdentity.test.ts": "3a600f1b51899229aa5f688b0ce6568bf1eb40ae6b9d9d445f8a28e939aaed77",
    "server/platformImport.test.ts": "b9ba2e1d9544510075eacd9603fec4d63a78f59853d398ac76b6001a9576bc0a",
    "server/platformLogoAsset.test.ts": "60618a6c571433bc1321a963604be70b5739b8a05775a90fed98dd16ded2cd82",
    "server/platformWelcomeEmailCourse360Branding.test.ts": "8493bb1d1c738eca25777a458e1830c300b690c3d722f4c6f371112221b7851d",
    "server/printful.ts": "ebe54f90582e659a3dfae7832a5c1bf1162d2ca577a1486cabad50682ae16b42",
    "server/printify.ts": "6d2d425d76fa56748af84d7c1d1c78f657706f485c67b9c5ee8808ad7871d85d",
    "server/processRichTextHtmlRoute.ts": "62d28ccbf107cd0ac8dfcbb6185402de7afa6ed38059412a396614802bdcc8bf",
    "server/publicCatalogRequestScope.test.ts": "2cf228a774dde8b654f8af20fa0971da1d54abb3498dfcea449d678a98156c85",
    "server/publicDigitalProductCheckoutScope.test.ts": "18d0bd52e5bc75eddf7f857b9858e7a2cc64cb1db9a812fd1771f3e7a340e70f",
    "server/publicPhysicalProductStorefront.test.ts": "227a3ad77dfcbe02505c473b84bb041080c7e9d89c276c062ee7bcb8e133576f",
    "server/publicQuizDeliveryScope.test.ts": "242bbef882bc90044e804c2c79104b4cd357da7e497b47e649a8923703b1efc8",
    "server/publicQuizPlayerMockExam.test.ts": "554d0d5cd8e2b5d3256a506785169a903ecec0de97487658060d6c55e6f4242e",
    "server/publicSourceOutputGuard.test.ts": "9fe673253cf3e9fb0db5f7a844446994de1b39465faeb31512c0bffb6f17c21e",
    "server/purchaseAndPaymentEmailCourse360Branding.test.ts": "cb49961027efc1c94322b2b09aad321bf9576117074eb6d678ee9f219524dcdb",
    "server/questionBankActiveOrgScope.test.ts": "1ea0c78f93317e3b20eb77be81d435cc27de41dcdb1199c834338505c0b14387",
    "server/questionBankDb.ts": "f95f76c09ba788f2c16755135c7d3e0f87420deff81f8505e0b5ce45757db29f",
    "server/questionBankRouter.ts": "95f4b234bdd5803d5ab159d3c0e499fbc61ee82f24a91a283a9760f3f82c2fe5",
    "server/questionOptionOrder.test.ts": "4776bcdbe1806fb2a4ec3e227e14fb7fd885211f5a3e66a0e7b90abda9260b91",
    "server/quizBankActiveOrganization.test.ts": "0738291c9b53a7f89f22bddd2e4c7e1a5e64fff6bab109a002c2fa6b6b1bcb42",
    "server/quizBankISpringMediaImport.test.ts": "7de2e4086eaf64ed1b4d28a90bc59c6c94651cb136cea25e00b1f214b59b5ab7",
    "server/quizBankQtiMediaImport.test.ts": "d23dc9565a1538b9eb60ebbfaea8428dde2b261b11d165125293e1130a24ca8b",
    "server/quizBankSourceGenerationAuthorization.test.ts": "2e30876c3e7eed92b8137a2aa8220aefb1d180c9b4f5cce31b9aaab69222d1a6",
    "server/quizDb.ts": "81822a898338c9b13d7483a2b2100cf1d1783eac8b87786a70b454d98e522d56",
    "server/quizExcel.ts": "7d086369714cbe8cd79fcfa0d52058ec75fb416e865bbc94f6c61fd3b2c05086",
    "server/quizFileQuestionBankImport.test.ts": "b39d414cff38ae63e55e191471e331d79bc47182af2d42655989fe49919bba93",
    "server/quizImportRoutes.ts": "b131095802acf940c8c4f0f3e62547aba254c17c6fca29209871b552b19ff53c",
    "server/quizImportScope.test.ts": "44a5fcbc47fee8187b76b93ae7a1477f7a8900ac012377fa0e476a50a2805edd",
    "server/quizMaker.test.ts": "de2324791447266d788084226a66014c99062a02d956af8c545a4e67b11c1130",
    "server/quizMakerFeatures.test.ts": "65e911718ed6e01ccdaeae4400d5755830472e25bba15dc8f691336702394074",
    "server/quizMakerPublish.test.ts": "3428be43699772b8c01eac811e4d133e7c6082e8a0e43f6e693a483af7bce59f",
    "server/quizMakerRouter.ts": "1d1e843c84f036cddb0b10803656bef2c477325f67826b2ace4c25fd38ac6f20",
    "server/quizMakerServerScoring.test.ts": "a1f5016835d33a1fa1702db184b6e41bfff81eaba86ab7901642f1258243b132",
    "server/quizNativeRuntimeRepair.test.ts": "ca59ac5b8ff26f8267fb37eb6db7761086324ca132d39ed1129ee5dbe91db53c",
    "server/quizNativeUiRepair.test.tsx": "727ced36adf86c9a46265dc3d9c704c1f6d466c95b71bf901093957b60436c72",
    "server/quizQuestionDependency.test.ts": "0a820c761fc391bc0508e471156b1a55c8c9d591c49b7229c014089e4c5f5a65",
    "server/quizScoring.test.ts": "a41695592ab698e97e69eefca36dbab156588edcd7f1ed6d251ecb787e593406",
    "server/quizWidgetLaunch.test.ts": "187636421045111a22f6a1c2676631c58e9014b73f0341af526bfa3de9d11e3f",
    "server/recentUpdates.test.ts": "be2a2cb4b61a2ecd50d3072ca8148e3e22a043a913e5fd2a275b2c59b8b2c397",
    "server/reconstructMathRoute.ts": "41fb782bbbfe676d0172ca802ab8976940d9e06db6ff3ef975347899cf4bf363",
    "server/recordEdit.test.ts": "9cfbec37bffd21219e69e6ad8f37f7a5421b3df24ccaba7c6eed7bf62288749d",
    "server/richTextPasteTransform.test.ts": "c1d4346e4b88a113fbe41e1215d4c4e6dc98cee7d4d73d18ec86bcba230f70fe",
    "server/roleGuardCourse360Support.test.ts": "919e3ccf8f4b30799229d9cc010d00dfac3b1c6a10ed6a72a8d9961c4585c8dd",
    "server/rootBootstrapFallback.test.ts": "1e0396c12a40cf2e6d22f1852d1d2a02b92e4f7e1d18fdf3c758724c35590ee7",
    "server/rootBootstrapFallbackRuntime.test.ts": "117f0fbb4b9a7d9ed8acc35b804c96d04886a1c659deeea37d5172fefd42208a",
    "server/routers.ts": "02e09e0eece3ed03e1fe7835a43ce10ac9ed04c2a2268ec333ceae3c9fe32e1d",
    "server/routers/adminUserRouter.ts": "1160b2f3c82ac9e91c75a90f24a8ad55e962dfa49cfcff12caffb28a217e3190",
    "server/routers/analyticsRouter.ts": "586a65867abcf62c139b3cc47a7d984cc9757def1fe6e592d1a02c4a56a90554",
    "server/routers/blockTemplatesRouter.ts": "989292e7191fc1e809e4510a4a4420c16db87a7be5d63607145e9c7159f03a73",
    "server/routers/blueprintPurchaseRouter.ts": "6e5403eca1d6f12a36828253cbe547bd0f943a793d974e24af90b610a0faad63",
    "server/routers/blueprintReferralRouter.ts": "b0af431514e69070b900fadf476fe40a8def69fa76e312791b7fc7224140b01a",
    "server/routers/blueprintRouter.ts": "f80a9e552dc5270c8044a60451a701c81537bba35875606de4393ae350b79925",
    "server/routers/bookvaultAdminRouter.ts": "7cc4dd16fb33671b3612f100959786646dc1b803e3e9448109db61c7aad7667f",
    "server/routers/bundleRouter.ts": "f020824295ebd4fd67592687be2a8e1d1a241c45c6917c2b754389c55dd239f6",
    "server/routers/cmeActivityFormRouter.ts": "4734bc0e625330409dd56d8771f82f2409d5dff7d0aafe28aeda2770c3c6f80d",
    "server/routers/cmeDisclosureRouter.ts": "af7eee4aa776a1d20d7beae6e650baf67d2c6acf4f1507dd4180f69959f4df79",
    "server/routers/communityRouter.ts": "f71ebe8e6d5275bc72ed7e5496bf74e9badb1b49503b77b947e792e6a08f6f1c",
    "server/routers/contactsRouter.ts": "d03563680cbf5abe411fdac90c6f6567728bb4a3045f114b50c0d3a0542d33cc",
    "server/routers/contentAvailabilityRouter.test.ts": "de7d3bb2eea205825819f22e09e4f9ab9e4ebfb9082cf4ab75143b8adcf9eb79",
    "server/routers/contentAvailabilityRouter.ts": "b4b8a2d63f1f43bba3a9073a91bbf5bd936197e979e12dec4bcfb3f93a44cc25",
    "server/routers/downloadsRouter.ts": "5cf3add1881e98fc25c3778cbf6dde17d64a5a478a748562786423c7144787be",
    "server/routers/emailAuthRouter.ts": "60f5eb1291f6cc942aa7163c074184b28653877a4570a6c741c85a5c5d5351fc",
    "server/routers/emailCampaignRouter.ts": "d7fa49be97988657dd6ccc2786588b740978dd36e0145fd6667db91efdbe6664",
    "server/routers/emailWorkflowRouter.ts": "132c4816173f0febf998a1edf83826de53f1c8cfda6550dc92223d8e5a2281d0",
    "server/routers/embeddedCheckoutRouter.ts": "2ef99f93c1383ce4a5b29ac38b718abc131a24fcbd89ba3a16c9c28e76a4147f",
    "server/routers/formBuilderRouter.ts": "606a2af6ee00f972b7f1a91e9cb60bccbd1564b0b104087ce43795e760fc8520",
    "server/routers/funnel360NativeRouter.ts": "b011970024595685df6c6d1112636d3009eb26a556eb11123f1c2ee6f9bdf82d",
    "server/routers/funnel360PublicRouter.ts": "bbdb1bc1442b9a05dd773fde6a765c4a140497810dbad79719c4637a658524ef",
    "server/routers/funnelAiRouter.ts": "50c9b620c7bb579e0e6cd02672eecb5eea4f27e293a089b88ade9b85a14c05c5",
    "server/routers/funnelRouter.ts": "cb2ecf57c4c2d3489cd2f722eb2eba144468c43bb2c87c9423774e1c49abf160",
    "server/routers/generalFormRouter.ts": "7cb4c6725a31665ac9987b6045ae0f7e2b4eba623f7324a71f5eb5600b559b70",
    "server/routers/invoiceRouter.ts": "2b58d30833dc12c420aa2d89b7f9fb618bdeb7016a791ef4f86b10f062540b1e",
    "server/routers/ipSharingRouter.ts": "e2db6d139b2530cc50dc6174ca1a92993863d8ef2ddefd7e4c9e82e606fe3017",
    "server/routers/lessonCommentsRouter.ts": "1cabc1d9b26d8d26efb64474ff21cb95ba13c839d4d9aa10002e88bfef444e4e",
    "server/routers/lmsAdminRouter.ts": "b475c494bf060c19f050f3fa28b723b63664e30412c1b67776d8d17745e9543c",
    "server/routers/lmsCheckoutRouter.ts": "4fd0bad19b586246f2e3a37c0a785ebb7a139d056a52c8fb331a12b299f54bf7",
    "server/routers/lmsCohortAdminRouter.mediaUploads.test.ts": "a7148e1e414bf5ad0cb9acf4cc4406177e56efed9207d200fb13fdc68c644bdf",
    "server/routers/lmsCohortAdminRouter.ts": "5473f6bcdde128da24df6841bf4ef724d32e401bca411ce8efea80080ccffcc1",
    "server/routers/lmsCourseBuilderRouter.ts": "765704cb21006eeb6d7f4b4b2a633d8d1c325a63bf09ef1c300d1d8b2745888e",
    "server/routers/lmsEnrollmentAdminRouter.ts": "0dc9374bf3377d27f4084d9a7a055c3bb24b028c5abb930c883a509b4de3499a",
    "server/routers/lmsHelpers.ts": "93dda4b8db6a01b2d38fe0a9ce903d23e1218093ce6cb3495cb77e5313c0902e",
    "server/routers/lmsQuizLandingRouter.ts": "6c81943cd16fef9383c1937588509fe7318b38368df9622595d4a4f0a4727287",
    "server/routers/lmsRouter.ts": "ff9b92e981125189e6c0f3438d4fe83e4539895e83d359e3d6343fff7af19c53",
    "server/routers/mediaRepoRouter.ts": "9990b90b11716c1e46aeaa6ef44e848eb6ab5511ef35451ef217d795429cca0f",
    "server/routers/newsletterRouter.ts": "7ccab8661b993e878f0d2ea6b2f9505a6a917a992c1a2c4c6979f89a5fb0ea66",
    "server/routers/orderBumpsRouter.ts": "a8cb8eab30719c641af4025e99e63cfa5b6f8f2db2bf748f7606c3b39e7f24e7",
    "server/routers/orgAccountsRouter.ts": "6e189dad1d33eca0427b98b472c89fa1ba1543f737e62e36a7bfea81c6c496b5",
    "server/routers/orgMergeRouter.ts": "30dcecdff81d1a4bafb039f618694f3333feac924b309c846b4274d11c7f941c",
    "server/routers/pageScraperRouter.ts": "452190ac2cf5a827729c6d7e9b16a4f4787ba79d4e08701c2e7ff321323ccda9",
    "server/routers/platformEmailWorkflowRouter.ts": "306b23fe4f71d2cdbbb122f780c725618389054bd9703044ad565fe380a04da2",
    "server/routers/platformImportRouter.ts": "a50b22695b2860d159b370fd7858210e8bec8c6f10d62e84b2c538713104252a",
    "server/routers/printfulRouter.ts": "9899dd023b8e78f40b70fd44c9a01d95a2cd76b6c811e53a655daf50b74c1d7a",
    "server/routers/printifyRouter.ts": "7aeb1774b18f43c0d0dcfc67ec1ad43e13caa32be5d5a92bea43f1070d54234f",
    "server/routers/productsRouter.ts": "5906fb87d114c65c975ec9e462c46c29c00c2dd359ee4b62044f9e80d91b589f",
    "server/routers/questionBankRouter.ts": "4f40094d1f7d5cc87049c26c5ca8ec440d3369d4a31c2d660a2c6893f7c40677",
    "server/routers/quizBankRouter.ts": "00c99553531304a14e17009379717ca2e636d7baf8eee954503bb57781a0c3fc",
    "server/routers/quizRouter.activeOrg.test.ts": "f20c38d40c895b81b91ec7ad43a9d0485eedc6869d58b5553b6ebedefcef6023",
    "server/routers/quizRouter.embeddedAccess.test.ts": "94668a2746a99b77c564e114cdaba20641b89de86b4b4a52b860acf4c2ce49d4",
    "server/routers/quizRouter.ts": "29636bc762cf8159867b3a346e81e3b932d532e0ec5ff3219d4b086bc52bb1c5",
    "server/routers/sitePagesRouter.ts": "71d1b41850d5bfba7cbf13647f2351ce3cda82a0c418b0db1144289751b20b8c",
    "server/routers/siteSettingsRouter.ts": "f1d82560bbcff8c63598c236e87b89a41061d6afd417fb54d21c13438567f8ba",
    "server/routers/socialContentRouter.ts": "cc42ee072f75893882e949f808275eeb6f520d2024c19e025acd6bcb0c65e6b3",
    "server/routers/teachGamesRouter.ts": "6f968ec929c6d356bc1fa329b06013e48339cabc30e9f626271d833c5fb40ce3",
    "server/routers/webinarAdminRouter.ts": "4789f4726843b99b27a8ea8c01b73c128b6e5483675420a11fd8e38e2e1c0a3f",
    "server/routers/webinarDuplicationRouter.ts": "06d4d8067ca95649720f2fa91264156f7e13b3de1398e7356067570bc032f7c6",
    "server/routers/widgetAdminRouter.ts": "02f831d30743df900d5efaa0588a5a6626f36d26e8c3ff80d72e2b1860228bda",
    "server/routers/workshopRouter.ts": "1f9fb79dc051b7159baa342fc33924cc6df1cd52e063eda837f5ac88645609aa",
    "server/routes/emailTrackingRoutes.ts": "885cef56454998a6383138dc830e4cf3a90699125ef34ed0e9483dbafad11c08",
    "server/routes/formEmbedRoutes.ts": "8ee4e10f0af4c49176d1e1493b5864956919d882d619930e1a64fb1b6eccf50e",
    "server/routes/scormExtractor.ts": "21105811a9796227d13831d0a5b8630eaa2662ab0b56a4c6b321923762ebe673",
    "server/routes/uploadAiGenerationSource.ts": "2f4bfbf4a24941c68c6f41f203042ba469b78e0948b83c2156430c6f201beb42",
    "server/schoolProfileCourse360Support.test.ts": "74411c18d13e27c46e5729f86d8f5535a6039d7f35d183797ee52b8d47b8c043",
    "server/scorm-host.test.ts": "aefdb81fcd33e43e83601cb8708a8f3f47575864eb1551569b916184d851fa5b",
    "server/scormGenerator.ts": "a4f4b97049de5ef0de0c0c47e2626bc3b85b0027cfc591bd43582d9eec330ba8",
    "server/scormHealthAlertBranding.test.ts": "7b3380edc942f21be3b913aea818445204543d3d98b5b9fc94c87c825545101f",
    "server/scormParser.ts": "d117156e0b4413c878d1f1969b756570a3e9c77d8f0eddbe808bd20e36316dd2",
    "server/scormUploadRoutes.ts": "6036a8464214c439d96d961c8af95b90cf3c2519a9ad0e11884f92a4baefe293",
    "server/seedPackage.mjs": "ee085dee5f99a3428a139737180412e822fd2aa43cec2f371089d721ecf017ed",
    "server/sendgrid.test.ts": "ff61ded6dc34cbf65bbcfc86d6a4b8758a585845ab3156a62f538d6af5cd5f8b",
    "server/sendgrid.ts": "8c6fa56f4b7826f304d872daf1c0a8d54a9627e96b3715b31c482774854672cd",
    "server/sessionCookieDomain.test.ts": "804e5ab822bc0948c38e044cc334bf9ef0cea2963d6f49765561596604eb0261",
    "server/sharedEmailFallbackBranding.test.ts": "5847bae5739af91b4e8684996e58362c81d5d503feca1e495d1604e99aceb14b",
    "server/sharedLayoutNavigationRender.test.ts": "06db332eed4c10d9cbb4da36fc939289f7db04a497021bd28e34e173f03c3fe2",
    "server/sharingMonitorCourse360Branding.test.ts": "6a2e7dec7e8749149be16494c7982bfcc2968778f6c6bec705f930b2a34ffa52",
    "server/sitePagesCourse360Domain.test.ts": "2685a4de190d5fdb8bc93214fbf82c6173f3db98158bb81d7bc22b895a8b39d4",
    "server/siteSettingsPixelExclusion.test.ts": "2e64965ec70b03be6da6c345fb380259ce1ac3c568b3b00038c4765ed46f2103",
    "server/socialContentRouter.test.ts": "56f703fd198f4574a9c7c47e67aef2fb969a9fd36437a807934e3c1be02587f3",
    "server/starterTrialVisibility.test.ts": "5d350ef3975ba487c696f812bc469803ad403e10cd7c964f6ec9834e6e2a3d68",
    "server/staticServerDomain.test.ts": "d303ff0710c8ab4166c6f2f7ad8bb3f6dfd48baceb97597c56c89e8b377522b2",
    "server/storage.ts": "ea0751f5dfe5c313f2de83275c911fc69eec02ceca2c6dbc1abb397dbdd3924e",
    "server/stripeCheckoutReturnOrigin.test.ts": "f109a1510e8abd5a1251158eb76dbae44b75f48469f92c95cfb31c78fccd8a6a",
    "server/stripeCheckoutReturnOriginProcedure.test.ts": "76e741a6d54b90f4c40b99de99b47041c54de8ebecc1ad46b541df88b80a2a56",
    "server/stripeDisputeNotificationBranding.test.ts": "e607dfc138fa8959fb8b3466764729ca51dd902f81cd6fe9a252d2b21d506f3d",
    "server/stripePaymentLinks.ts": "2d14da5fafc23a0ca77c7711b866eb137f890bb938fb66d3dc970371810be59c",
    "server/stripePlans.ts": "2a362ad0a23feff4de1e8473134c4890b13d67d8db30f2fb2d54700ffd871834",
    "server/stripePlansCourse360Branding.test.ts": "a1c388adb9df84a1cd7e2f56802defa9ce00fa946efcd179f6678f668f658471",
    "server/stripePurchaseNotificationDomain.test.ts": "1f7391d4d4d5cf3d9fac7552863ff66052e88a3254c889acb69630bf1123f16d",
    "server/stripeReturnOrigin.test.ts": "dc7eba746328aa30cd1642619d33a22f68e9af73329d7b81c8d1471256d4ed47",
    "server/stripeRouter.ts": "bce0f317c6a11ef3f11a5d928d7ab1b65f411b66148bdcbef5e26fa7350ac58d",
    "server/stripeRouterCourse360Checkout.test.ts": "bce327267027b62f1a4197ea2d05e0f54a6be6cbb4d7ec5a4f43343196bee5e4",
    "server/stripeSync.ts": "d06633a1fee02df18d3d89fd8c350cbd6e8b1585d980bc550b6dbe2525afeb6f",
    "server/stripeWebhookRoutes.ts": "bf3f2aa09167b2790e25829bd2836104e59adf77c504fab3ebb71d29557d9a87",
    "server/subdomainLearnerTheme.test.ts": "9e3c3e8caf3209015c2038223e555e667079ed0a5acfa44f4f6bd533b89ea171",
    "server/subscriptionEntitlement.test.ts": "f6501fffcaa6dce60040e346ee8ed2fa01cacb25a62fdd5ce1daa1578bd113ca",
    "server/teachable.ts": "74e31e6c9398f7fc2c6419b6f32a91d89010450a3653587ae9fd3c733e58dc63",
    "server/teachificPayRouter.ts": "d3ace285678b9fe3002600efb1980f361417b78b45f8210d7c337106f86aa65c",
    "server/upgradePromptCheckoutOrgUrl.test.ts": "a24fe6396db42fb9c7536ae8dd55de48df2692c78d7866a1c1dbb7facbb5789d",
    "server/uploadCourseImageRoute.test.ts": "7e78bcc9bfc5e130ccb769bc899cb34f97138358a145560982627b9627b0eace",
    "server/uploadCourseImageRoute.ts": "7790e0b25f3ef521e71d7258ae855f71d928a87d92641b2ce31d73e469ef0a74",
    "server/uploadCourseImageRouteBehavior.test.ts": "ec0fe04940836060b67d40a6402afe382bb4b98ee888436170497e8afd790e6c",
    "server/videoEditor.test.ts": "5c18ccd3c289706a8e1fa591d65ee7a958fc784009671452942f1214b55e7809",
    "server/videoScraper.ts": "ff9aebb67c98bc4d6434a176ed17e8aef13a976fdfb0ba3bd6227330eee8cb48",
    "server/whiteLabelTierEntitlement.test.ts": "b1d41469fbefd99b4d57d6d8275a910f38480e8f13912f14ec481aedf6e105c6",
    "server/widgetRoutes.test.ts": "0b2cf6363c044413b54bdb04dc31ab52ccf65fc3616d8da1ddbb82726cfa7528",
    "server/widgetRoutes.ts": "aef2855a183ab44c60a784f978ce0ea356699e25598c0b04d7dad8d4aa2b90ce",
    "server/workshopParticipantEmailHandoff.test.ts": "134265a5a2b39d2c53344206db8423ba02dcbc8c9331a7beb19f0126b187716c",
    "server/workshops.test.ts": "c436ac8bc54a83b65da9d335052d03df3d80cedcff87df1505d78e744e39d9a3",
    "server/wysiwyg-builder.test.ts": "26e7d182870a2a3ae0b8c16a71a693e86da202eb2e9bf0d630f71193e7d47594",
    "server/zapier.test.ts": "1d7a88037228e521e40aae154cb8949a0fc0bce1dbc4377b2f06e8d0008f1b57",
    "server/zapierRouter.ts": "d53b7fd15f0977ff0868b442aa23fa80ada981bb92a14e0db791ecb24fcc163a",
    "shared/_core/errors.ts": "52bee7d152045eaa009083e26a4cbc21d413c80b0403a23c4b5572141dec942a",
    "shared/brands.ts": "5c76049dbe4ed8d00cc2cb8e4d19b666c6d698c9f940ee3115cc3ca7a0dbda50",
    "shared/checkoutPageConfig.ts": "a38e8f4af7fda496a53fe1537ac05ba58278a00f306b91308d6325aa2255d933",
    "shared/cmeLessonCompletion.ts": "be099fdecf13d3e7379af810019394a9a3cb186b8b2d2fb8edf07d0e96dd2d7e",
    "shared/cohortSessionDates.ts": "4b2c798b12ded629b1f0056544112c3a35e69369fa8ca65126b45450b28634ae",
    "shared/communityFeed.ts": "fa5b49a8cdd98987877efc593a13959e749040400adbf7c4595ae36ae2327806",
    "shared/communityMember.ts": "265164de4868367167812cff27da06e66d374e669b4cf6d110c9b0bf70c2d453",
    "shared/communityText.ts": "2f870c42eb5026b42bca6f39ec4a98cb50f0bb21d2e569e05a0593a30d5230be",
    "shared/const.ts": "c88aae594d6d16901da9729cf3aae335a614cd0b8a1621b1c869c4f64e3315a9",
    "shared/course360AppPurchaseIntent.ts": "f2255fc9c2518def5f1f46cd26a9198a5b5f28c53e5dd2d1b8c10716605ad83d",
    "shared/course360CheckoutConsent.ts": "3e94bb6aab684a1cbe6bff0e17743d9ee0ef5ec6a30a5982a521561d2fdb9187",
    "shared/course360CreatorExchangeDraft.ts": "65b88f9d006b0d031f5e1ce332d244c9790be42e5a01dc2356e5400dc54451df",
    "shared/course360CreatorLayouts.ts": "62dba81178d858c5e643dc724105a60af38ab7e675e406e1025c4804c87c9b7e",
    "shared/course360CreatorModel.ts": "7f0e9c0642ffdb7016c1f6d47624ba9802200c2e61b3a4f059f5198720db0306",
    "shared/course360CreatorOwnedImage.ts": "bd03e5a7b6f6bf5c502cbffe484ed6ed7444c9c976516618d2320cfdce1d00ea",
    "shared/course360CreatorRenderer.ts": "bee93eed12f76406dbe43c8372c12dd3f4596ce564ca83201bb46172c52e90b8",
    "shared/course360CreatorRuntime.ts": "c75eee7ffa16e8354573b7b6905c286ab13e9b5a8da8806946203af32be048d7",
    "shared/course360CreatorSaveQueue.ts": "7230ad42f0de12ed9a93fdda440daf31f4e64ad9e9e8580475eddcf01d5090de",
    "shared/course360CrossToolOffers.ts": "94c18185810e4dac8185f8376a1af846558ead0ba8532363f00fc3b62cb3ff18",
    "shared/course360DisplayBrand.ts": "0e205c004ed3b422a41bcf4e53f84082eb7dd8a05da59ea5ca8d118ecd4776ad",
    "shared/course360PriceDisplay.ts": "8c0a76bdbd447dffd6a67864c5442b28aefa2dc0f71eda55ddad16a55ab11a08",
    "shared/course360Pricing.ts": "102f39c2995ee5bd5af45366e725e3df418fb8002d647809b62ed102202201dd",
    "shared/courseTheme.ts": "fb91ac75cd913e2642d0dbcae3d4d60f1abca922e32966db4909704d2846c6c5",
    "shared/customerSubscriptionBilling.ts": "3008ffc769d14f77482ef67afaa6284f5463890a7dd27d3ff854001b44fb5d0e",
    "shared/emailCampaignAudience.ts": "bea3f9ceace0bd7d21ea2f7bd0b40f230865761fcdf1a0a74d3d642ccf1e2711",
    "shared/emailCampaignLayout.ts": "0ad4f5f488228e76a48c8abaf513d06bbb618c2aa8a74e7d821c2bafc4042278",
    "shared/emailCampaignSchedule.ts": "06f65db33c4bdf1c2203034e3eefb31b55eb9a0a0cb3d9d9e43ba478b9824c47",
    "shared/emailRichTextHtml.ts": "ae644cfbe9bcf9092617dd54cc0b9dd5cbf30d164a82d5018fdf3ac093a8c194",
    "shared/formAnalyticsUtils.ts": "0107093242ba08252a6725438333cb32884de9680e250a671dbacb8afd8294fb",
    "shared/formEmbedWidgetTypes.ts": "84433ddfd6b7a41434ceabc31b65ee2c51ed0fe97bc1c39f8bf225bf9f763175",
    "shared/formItemUtils.ts": "1a55e2302781c30c10dc07ec96df09f8015147380cfdadcf06422376b8edd689",
    "shared/funnelAi.ts": "b39910285b3a5ec491ede7a31e227cd8b00019a0f443c3801ada5a00bccac783",
    "shared/imageLabeling.ts": "041c1db9eeb530cee66f4999676ea42250d79ce285a921c92301296e86451ee4",
    "shared/inlineLessonQuizCompletion.ts": "15b8239b0ee75ea949c898c1b98d27e753d690074b8ea9077b63be6cdb2a8687",
    "shared/inlineLessonQuizFlow.ts": "6999318584ac430743b72e9d4e59dbad45b7c23d6ca33011b445637d8bb3cae2",
    "shared/mediaRepoDisplay.ts": "90bc414ad1c7b49aa0af871796f7104de7bf6449fc7782ec9e5e4dab2c6ecfd9",
    "shared/mockExamFlow.ts": "9b7ec8029efab33efebac8c69fa5fe8032a5629e42030dbba3caa49a3a2538bd",
    "shared/orgAccountStatus.ts": "802ad0909e998baba2c4f488f8b8ecc507c0bb48fd6fe5caf76942bb603a9fb1",
    "shared/quizQuestionDependency.ts": "6b0562a5977d77722f0a01a943264f426b31139d6b62f9a801c24a5e5b01f870",
    "shared/quizScoring.ts": "8a637c97eaf054eed08f7d46b51bccdf005f2f5fe7ce8c7c8a27b8cc8bdb1d27",
    "shared/relatedProductsBlock.ts": "95ebcd00b39f70e58ebce4e277cce815470dbe4419380134ddcad15a6c824e90",
    "shared/richTextPasteTransform.ts": "0f5ebb1c71f4f44dac75d08271e7c5c5885e1c47f59bb9bbb6e71dcefcd90e2c",
    "shared/sitePagesConstants.ts": "9e2eff689d6aa353112f93a44a49fa9feb670cf7b5227904d9b13b8008275e35",
    "shared/slugUtils.ts": "96911d9f6143db64bcab6f96ea205aaa2ae2441ecd8f587251e37f3b2fd641b0",
    "shared/subscriptionEntitlement.ts": "d053463aa6489e04b989ef801c24262de747e6831fedce16ad724ba413d80788",
    "shared/tierLimits.ts": "024127c5371f5f53f074e4d1c9e9fce8fa9791265e31700751c285d509e0eb04",
    "shared/types.ts": "959aeb30b032e203677e278922e97988b7cbcb56485694458298859af5589974",
    "todo.md": "ccf40f8b2dad49630213c65f0db1faf64b982598a0051fed19565c6579cacc18",
    "tsconfig.json": "8d9aeff734342b46e4300b58ced6cd435d9a538a7fabe1647098bf00822d925f",
    "video_Colorselector_analysis_20260403_103817.md": "86cab7dbab56ac4c9c74467cba651202919b1780620c423ee25940b423b468f0",
    "video_Video_2026-04-22_205755_analysis_20260422_210007.md": "1776fbd8c7989ce8b307acd3a44121e7f206413d5d4bd52f04c290dbd157611b",
    "video_Video_2026-07-30_152141_analysis_20260730_192308.md": "ce02436ce6fa4ba68abb01cfdf3a8af9af1d74deea53a5ce5e30e8f6e2553f8b",
    "video_Video_2026-07-31_184021_analysis_20260731_224227.md": "a7a9eee0abbea62b45c5ecd3de0eab04e3fac10c753014e0104bbff48cdd3ffc",
    "video_Video_2026-07-31_193718_analysis_20260731_233834.md": "5628eeffcfd2d9ccac3989e508e43279a3e83b745f1a0ba600220f58c4b10d13",
    "video_Video_2026-07-31_201434_analysis_20260801_001559.md": "3177a9a5f9b4a20b17976b550467b601ae9043d4dbaade8fff6245cc0897fe78",
    "video_aicoursegenerationandlandingpagecreation_analysis_20260402_234800.md": "f2b4795b4e9b31c4b8231a603ad28ef8a95061b6d7a2318c831e7fb25caab387",
    "vite.config.ts": "0f5305794be1e7fb38d5d3465a6025817126d440265c49db41ca87096dd702de",
    "vitest.config.ts": "a0de83b3967226a98302bbb34aa2e1321890dba9ac1d1c8ce8a6b7989af87e44"
  },
  "oldTestPaths": [
    "client/src/components/course360BuilderRepair.test.ts",
    "server/activeOrganizationResolver.test.ts",
    "server/activityVisibilityScope.test.ts",
    "server/aiCourseGenerator.test.ts",
    "server/aiCourseQuickDraftScope.test.ts",
    "server/analyticsPdfCourse360Branding.test.ts",
    "server/apiPageCourse360Domain.test.ts",
    "server/appVersions.test.ts",
    "server/audioStudio.test.ts",
    "server/auth.logout.test.ts",
    "server/billingPageCourse360Branding.test.ts",
    "server/billingPlaceholderCleanup.test.ts",
    "server/blueprintPurchase.test.ts",
    "server/blueprintReferral.test.ts",
    "server/brandDisplayConfig.test.ts",
    "server/canonicalCourse360Domain.test.ts",
    "server/cert-notes-drip.test.ts",
    "server/certificateEmailBranding.test.ts",
    "server/certificateGeneratorFallback.test.ts",
    "server/certificateIssuanceOrgScope.test.ts",
    "server/certificateSettingsCourse360Branding.test.ts",
    "server/certificateTemplates.test.ts",
    "server/checkoutPricingDollarContracts.test.ts",
    "server/checkoutTerms.test.ts",
    "server/cloudflareTokenConnection.test.ts",
    "server/cmeActivityDateFields.test.ts",
    "server/cmeActivityReportAuthorization.test.ts",
    "server/cmeCardioserv.test.ts",
    "server/cmeDisclosure.test.ts",
    "server/cmeNavigationVisibility.test.ts",
    "server/cohortLearnerGroupIsolation.test.ts",
    "server/cohortParticipantEmailHandoff.test.ts",
    "server/contactDomainScope.test.ts",
    "server/course360AccountSetupEntry.test.tsx",
    "server/course360AiControlsRepair.test.ts",
    "server/course360AiIntegratedRouter.test.ts",
    "server/course360AiIntegratedUi.test.ts",
    "server/course360AiIntegratedUpload.test.ts",
    "server/course360AiOutlineRouterRepair.test.ts",
    "server/course360AiPreviewRepair.test.ts",
    "server/course360AiProviderRepair.test.ts",
    "server/course360AiSourcesRepair.test.ts",
    "server/course360AppAccessUi.test.tsx",
    "server/course360AppBillingRoutes.test.ts",
    "server/course360AppLoginReturn.test.ts",
    "server/course360AppRootAuthorization.test.ts",
    "server/course360AppRouteMount.test.ts",
    "server/course360ApprovedPriceUiRepair.test.ts",
    "server/course360ApprovedPricing.test.ts",
    "server/course360BillingAccessRepairs.test.ts",
    "server/course360BillingCatalogRepairs.test.ts",
    "server/course360BillingRepairs.test.ts",
    "server/course360BuilderServerTenantRepair.test.ts",
    "server/course360CreatorAiPptxControls.test.tsx",
    "server/course360CreatorAiPptxPackage.test.ts",
    "server/course360CreatorAiPptxRouter.test.ts",
    "server/course360CreatorAiProviderBounded.test.ts",
    "server/course360CreatorEditor.test.tsx",
    "server/course360CreatorImageControls.test.tsx",
    "server/course360CreatorImageProcedures.test.ts",
    "server/course360CreatorImageProvider.test.ts",
    "server/course360CreatorImageStorage.test.ts",
    "server/course360CreatorRouter.test.ts",
    "server/course360CreatorRuntime.test.ts",
    "server/course360CreatorSchoolPublish.test.ts",
    "server/course360CreatorSchoolPublishPlayer.test.tsx",
    "server/course360CreatorSchoolPublishStorage.test.ts",
    "server/course360CreatorSchoolPublishUi.test.tsx",
    "server/course360CreatorSettingsSave.test.tsx",
    "server/course360CrossToolAccountSetupUi.test.tsx",
    "server/course360CrossToolCaller.test.ts",
    "server/course360CrossToolCheckoutUi.test.tsx",
    "server/course360CrossToolColumnSelection.test.tsx",
    "server/course360CrossToolHomepageOrder.test.tsx",
    "server/course360CrossToolIngress.test.ts",
    "server/course360CrossToolLoginMarketingCopy.test.tsx",
    "server/course360CrossToolMarketing.test.tsx",
    "server/course360CrossToolMobileEditor.test.tsx",
    "server/course360CrossToolMobilePreservation.test.ts",
    "server/course360CrossToolMobileSync.test.tsx",
    "server/course360CrossToolMobileSyncPreservation.test.tsx",
    "server/course360CrossToolOffers.test.ts",
    "server/course360CrossToolOnboardingReadiness.test.ts",
    "server/course360CrossToolPaidSchoolClaimsUi.test.tsx",
    "server/course360CrossToolPalette.test.tsx",
    "server/course360CrossToolTrademarkConsistency.test.ts",
    "server/course360CrossToolVerifiedCatalog.test.ts",
    "server/course360EmbeddedRepair.test.ts",
    "server/course360FunnelAiUi.regression.test.ts",
    "server/course360FunnelGeneration.regression.test.ts",
    "server/course360FunnelLearnUi.regression.test.ts",
    "server/course360FunnelNativeUi.regression.test.ts",
    "server/course360FunnelRouter.regression.test.ts",
    "server/course360FunnelStore.regression.test.ts",
    "server/course360FunnelVisualIntegration.test.ts",
    "server/course360InlineCheckoutIntegration.test.ts",
    "server/course360LandingAiDraft.test.ts",
    "server/course360LandingRendering.test.ts",
    "server/course360LaunchContinuationBillingUi.test.ts",
    "server/course360LaunchContinuationConsentContract.test.ts",
    "server/course360LaunchContinuationConsentUi.test.ts",
    "server/course360LaunchContinuationDigitalBundle.test.ts",
    "server/course360LaunchContinuationGuestPurchase.test.ts",
    "server/course360LaunchContinuationGuestUi.test.ts",
    "server/course360LaunchContinuationIdentityCrossTool.test.ts",
    "server/course360LaunchContinuationIdentityProvisioning.test.ts",
    "server/course360LaunchContinuationIdentityWriters.test.ts",
    "server/course360LaunchContinuationIntegrationConsent.test.ts",
    "server/course360LaunchContinuationIntegrationDeletion.test.ts",
    "server/course360LaunchContinuationIntegrationDownload.test.ts",
    "server/course360LaunchContinuationIntegrationInbox.test.ts",
    "server/course360LaunchContinuationIntegrationPreservation.test.ts",
    "server/course360LaunchContinuationIntegrationSignedGuest.test.ts",
    "server/course360LaunchContinuationQuestionReviewContract.test.ts",
    "server/course360LaunchContinuationQuestionReviewUi.test.ts",
    "server/course360LaunchContinuationReviewFixBillingMembership.test.ts",
    "server/course360LaunchContinuationReviewFixGuestBinding.test.ts",
    "server/course360LaunchContinuationReviewFixGuestCurrency.test.ts",
    "server/course360LaunchContinuationReviewFixGuestDownloadScope.test.ts",
    "server/course360LaunchContinuationReviewFixPreservation.test.ts",
    "server/course360LaunchCorrectiveCommerce.test.ts",
    "server/course360LaunchCorrectiveCommercePreservation.test.ts",
    "server/course360LaunchCorrectiveIntegrator.test.ts",
    "server/course360LaunchCorrectiveRegressions.test.ts",
    "server/course360LaunchCorrectiveSecurity.test.ts",
    "server/course360LaunchForms360Navigation.test.ts",
    "server/course360LaunchForms360Preservation.test.ts",
    "server/course360LaunchLmsAuthoring.test.ts",
    "server/course360LaunchLmsJourney.test.ts",
    "server/course360LaunchLmsLegacy.test.ts",
    "server/course360LaunchLmsPreservation.test.ts",
    "server/course360LaunchLmsUi.test.tsx",
    "server/course360LaunchOnboardingCaller.test.ts",
    "server/course360LaunchOnboardingCatalog.test.ts",
    "server/course360LaunchOnboardingDelivery.test.ts",
    "server/course360LaunchOnboardingFunnel.test.ts",
    "server/course360LaunchOnboardingPolicy.test.ts",
    "server/course360LaunchOnboardingPreservation.test.ts",
    "server/course360LaunchOnboardingRecovery.test.ts",
    "server/course360LaunchOnboardingTransport.test.ts",
    "server/course360LaunchOwnerDashboard.test.tsx",
    "server/course360LaunchOwnerLogin.test.tsx",
    "server/course360LaunchOwnerPreservation.test.ts",
    "server/course360LaunchOwnerScope.test.tsx",
    "server/course360LaunchPaidToolsAuthority.test.ts",
    "server/course360LaunchPaidToolsCampaign.test.ts",
    "server/course360LaunchPaidToolsDelivery.test.ts",
    "server/course360LaunchPaidToolsLegacySend.test.ts",
    "server/course360LaunchPaidToolsLicenseUi.test.tsx",
    "server/course360LaunchPaidToolsOffers.test.tsx",
    "server/course360LaunchPaidToolsPreservation.test.ts",
    "server/course360LaunchPaidToolsQuiz.test.ts",
    "server/course360LaunchPaidToolsToolbar.test.tsx",
    "server/course360LaunchPaidToolsWorkflow.test.ts",
    "server/course360LaunchReadiness.test.ts",
    "server/course360LaunchReadinessBootstrap.test.ts",
    "server/course360LaunchReadinessDryRun.test.ts",
    "server/course360LaunchReadinessJobs.test.ts",
    "server/course360LaunchReadinessPreservation.test.ts",
    "server/course360LaunchReadinessRecovery.test.ts",
    "server/course360LaunchReadinessRuntime.test.ts",
    "server/course360LaunchRepairIdentity.test.ts",
    "server/course360LaunchRepairPreservation.test.ts",
    "server/course360LaunchSchoolCommerce.test.ts",
    "server/course360LaunchSchoolCommerceDelivery.test.ts",
    "server/course360LaunchSchoolCommerceLanding.test.tsx",
    "server/course360LaunchSchoolCommercePreservation.test.ts",
    "server/course360LaunchSchoolCommerceRouters.test.ts",
    "server/course360LaunchTenantIdentity.test.ts",
    "server/course360LaunchTenantInvitations.test.ts",
    "server/course360LaunchTenantLinks.test.ts",
    "server/course360LaunchTenantSecurity.test.ts",
    "server/course360LaunchWebinarDuplication.test.ts",
    "server/course360LaunchWebinarDuplicationUi.test.tsx",
    "server/course360LaunchWebinarPreservation.test.ts",
    "server/course360LearnBranding.test.ts",
    "server/course360LiveStripeConfiguration.test.ts",
    "server/course360MainAccountMediaServer.test.ts",
    "server/course360MainAccountMediaToolExports.test.ts",
    "server/course360MainAccountMediaUi.test.ts",
    "server/course360MediaLibraryPickerCompatibility.test.ts",
    "server/course360NativeCompletionGate.test.ts",
    "server/course360NativeCourseQuizReact.test.tsx",
    "server/course360NativeCourseQuizRuntime.test.ts",
    "server/course360NativePlayerPreview.test.tsx",
    "server/course360NativeQuizReviewPanel.test.tsx",
    "server/course360NativeQuizReviewRuntime.test.ts",
    "server/course360NextCapabilityIntegration.test.tsx",
    "server/course360NextCapabilityIntegrationRouters.test.ts",
    "server/course360SchoolStripeWebhook.test.ts",
    "server/course360StripeClientIntegration.test.ts",
    "server/course360StudioCaptureContracts.test.ts",
    "server/course360StudioCaptureUi.test.tsx",
    "server/course360UpgradeSurface.test.ts",
    "server/course360WebhookLifecycleRepair.test.ts",
    "server/courseBoundQuizResults.test.ts",
    "server/courseBuilderDomainGuidance.test.ts",
    "server/courseParticipantEmailHandoff.test.ts",
    "server/courseParticipantExport.test.ts",
    "server/coursePlayerDeliveryScope.test.ts",
    "server/coursePlayerInlineSurveyRestore.test.ts",
    "server/coursePlayerLessonIconVisibility.test.ts",
    "server/coursePlayerProgressDisplay.test.ts",
    "server/coursePlayerSequentialProgression.test.ts",
    "server/coursePlayerWelcome.test.ts",
    "server/courseThemeInheritance.test.ts",
    "server/courseVisibilityEntitlement.test.ts",
    "server/courseVisibilityScope.test.ts",
    "server/customAuthDomain.test.ts",
    "server/customPageTenantScope.test.ts",
    "server/customVideoPlayer.test.ts",
    "server/customerAccountBilling.regression.test.ts",
    "server/digitalBundleCheckoutOrgUrl.test.ts",
    "server/emailAuthRouterQuarantine.test.ts",
    "server/emailCampaignAbTestEntitlement.test.ts",
    "server/emailCampaignActiveCourseAudience.test.ts",
    "server/emailCampaignAdvancedAudience.test.ts",
    "server/emailCampaignAudienceNoBrand.test.ts",
    "server/emailCampaignBrandingScope.test.ts",
    "server/emailCampaignEditorHydration.test.ts",
    "server/emailCampaignExtendedAudienceScope.test.ts",
    "server/emailCampaignLayout.test.ts",
    "server/emailCampaignListEngagementAudience.test.ts",
    "server/emailCampaignOrgScope.test.ts",
    "server/emailCampaignPromotionContext.test.ts",
    "server/emailCampaignReschedule.test.ts",
    "server/emailCampaignScheduleTimezone.test.ts",
    "server/emailCampaignTestSend.test.ts",
    "server/emailCampaignTrackingDomain.test.ts",
    "server/emailPromo.test.ts",
    "server/emailRichTextHtml.test.ts",
    "server/emailTemplatesCourse360.test.ts",
    "server/emailTracking.test.ts",
    "server/emailWorkflowResourceScope.test.ts",
    "server/emailWorkflowTriggerIntegration.test.ts",
    "server/emailWorkflowWorkspaceScope.test.ts",
    "server/embeddedCheckoutBrandExclusion.test.ts",
    "server/embeddedCheckoutFreeOrder.test.ts",
    "server/emojiEmailCampaign.test.ts",
    "server/enrollmentEmailBranding.test.ts",
    "server/featureAlignment.test.ts",
    "server/formBuilder.time.test.ts",
    "server/formEditor.test.ts",
    "server/forms.sync.test.ts",
    "server/freePreviewOrgUrl.test.ts",
    "server/funnelCheckoutOrgUrl.test.ts",
    "server/funnels.test.ts",
    "server/generalFormBuilderCourse360Domain.test.ts",
    "server/imageComparisonQuestion.test.ts",
    "server/imageLabelingQuestion.test.ts",
    "server/individualDownloadCheckoutOrgUrl.test.ts",
    "server/inlineLessonCmeSurvey.test.ts",
    "server/inlineLessonFlashcardResults.test.ts",
    "server/inlineLessonQuizFlow.test.ts",
    "server/inlineLessonQuizPersistence.test.ts",
    "server/inlineLessonRequiredQuizCompletion.test.ts",
    "server/interactiveQuiz.test.ts",
    "server/invoiceRouter.test.ts",
    "server/landingCheckoutTemplateDollarDefaults.test.ts",
    "server/landingPagePersistenceScope.test.ts",
    "server/latestUltrasoundPort.test.ts",
    "server/learnerEnrollmentPrivacy.test.ts",
    "server/learnerPrivateDataScope.test.ts",
    "server/legacyBundleScope.test.ts",
    "server/legacyCategoryGroupScope.test.ts",
    "server/legacyCourseMemberAdminScope.test.ts",
    "server/legacyDiscussionAssignmentScope.test.ts",
    "server/legacyFlashcardScope.test.ts",
    "server/legacyLearnerDashboardScope.test.ts",
    "server/legacyLearnerNotesBookmarksScope.test.ts",
    "server/legacyLearnerPlayerScope.test.ts",
    "server/legacyMediaLibraryScope.test.ts",
    "server/legacyMemberManagement.test.ts",
    "server/legacyMembershipScope.test.ts",
    "server/legacyOperationalSalesScope.test.ts",
    "server/legacyWebinarScope.test.ts",
    "server/lessonFlashcardGroupDraws.test.ts",
    "server/lessonFlashcardQuestionBankSync.test.ts",
    "server/lessonProgressConcurrency.test.ts",
    "server/lessonTemplatePort.test.ts",
    "server/lib/course360AppCapabilities.test.ts",
    "server/lib/course360HostedCheckout.test.ts",
    "server/lib/course360LaunchAuth.test.ts",
    "server/lib/course360LaunchAuthRouter.test.ts",
    "server/lib/course360LaunchAuthScaffold.test.ts",
    "server/lib/course360PaymentBootstrap.test.ts",
    "server/lib/course360PaymentIngress.test.ts",
    "server/lib/course360PaymentLedger.test.ts",
    "server/lib/course360StudioAi.test.ts",
    "server/lib/course360StudioRender.test.ts",
    "server/lib/course360StudioRouter.test.ts",
    "server/lib/course360StudioStorage.test.ts",
    "server/lib/course360StudioUrlImport.test.ts",
    "server/lib/embeddedLearnerQuizAccess.test.ts",
    "server/llmResilience.test.ts",
    "server/lms.test.ts",
    "server/lmsAdminFlashcardGenerationScope.test.ts",
    "server/lmsCheckoutCouponScope.test.ts",
    "server/lmsCheckoutRouter.test.ts",
    "server/lmsCourseCheckoutOrgUrl.test.ts",
    "server/lmsEnrollmentAdminCheckoutLinkOrgUrl.test.ts",
    "server/lmsFreePreview.test.ts",
    "server/lmsInlineCmeSurveyAuthoring.test.ts",
    "server/lmsInlineCmeSurveyRouter.test.ts",
    "server/lmsLandingAiSafety.test.ts",
    "server/magicLink.test.ts",
    "server/magicLinkRoute.test.ts",
    "server/mediaReplace.test.ts",
    "server/mediaRepoDisplay.test.ts",
    "server/mediaUploadActiveOrgScope.test.ts",
    "server/memberBulkImportPasswordSetup.test.ts",
    "server/membersPageCourse360Branding.test.ts",
    "server/migrationImportCourse360Branding.test.ts",
    "server/mockExamActiveOrganization.test.ts",
    "server/mockExamDeliveryAuthorization.test.ts",
    "server/mockExamEntitlement.test.ts",
    "server/mockExamLearnerFlow.test.ts",
    "server/nativePhysicalCheckoutFulfillment.test.ts",
    "server/nativePhysicalCheckoutScope.test.ts",
    "server/newsletterCampaignAudience.test.ts",
    "server/noDedicatedTts.test.ts",
    "server/orderBumps.test.ts",
    "server/orgAccountLifecycle.test.ts",
    "server/orgAccountsScope.test.ts",
    "server/orgLinkInvitationDomain.test.ts",
    "server/orgMerge.test.ts",
    "server/organizationEmailActionScope.test.ts",
    "server/organizationTransactionalEmailRouting.test.ts",
    "server/pastClosedOfferingLifecycle.test.ts",
    "server/paymentDeploymentReadiness.test.ts",
    "server/physicalCheckoutOrgUrl.test.ts",
    "server/platformAdminCourse360Branding.test.ts",
    "server/platformEmailWorkflowScope.test.ts",
    "server/platformIdentity.test.ts",
    "server/platformImport.test.ts",
    "server/platformLogoAsset.test.ts",
    "server/platformWelcomeEmailCourse360Branding.test.ts",
    "server/publicCatalogRequestScope.test.ts",
    "server/publicDigitalProductCheckoutScope.test.ts",
    "server/publicPhysicalProductStorefront.test.ts",
    "server/publicQuizDeliveryScope.test.ts",
    "server/publicQuizPlayerMockExam.test.ts",
    "server/publicSourceOutputGuard.test.ts",
    "server/purchaseAndPaymentEmailCourse360Branding.test.ts",
    "server/questionBankActiveOrgScope.test.ts",
    "server/questionOptionOrder.test.ts",
    "server/quizBankActiveOrganization.test.ts",
    "server/quizBankISpringMediaImport.test.ts",
    "server/quizBankQtiMediaImport.test.ts",
    "server/quizBankSourceGenerationAuthorization.test.ts",
    "server/quizFileQuestionBankImport.test.ts",
    "server/quizImportScope.test.ts",
    "server/quizMaker.test.ts",
    "server/quizMakerFeatures.test.ts",
    "server/quizMakerPublish.test.ts",
    "server/quizMakerServerScoring.test.ts",
    "server/quizNativeRuntimeRepair.test.ts",
    "server/quizNativeUiRepair.test.tsx",
    "server/quizQuestionDependency.test.ts",
    "server/quizScoring.test.ts",
    "server/quizWidgetLaunch.test.ts",
    "server/recentUpdates.test.ts",
    "server/recordEdit.test.ts",
    "server/richTextPasteTransform.test.ts",
    "server/roleGuardCourse360Support.test.ts",
    "server/rootBootstrapFallback.test.ts",
    "server/rootBootstrapFallbackRuntime.test.ts",
    "server/routers/contentAvailabilityRouter.test.ts",
    "server/routers/lmsCohortAdminRouter.mediaUploads.test.ts",
    "server/routers/quizRouter.activeOrg.test.ts",
    "server/routers/quizRouter.embeddedAccess.test.ts",
    "server/schoolProfileCourse360Support.test.ts",
    "server/scorm-host.test.ts",
    "server/scormHealthAlertBranding.test.ts",
    "server/sendgrid.test.ts",
    "server/sessionCookieDomain.test.ts",
    "server/sharedEmailFallbackBranding.test.ts",
    "server/sharedLayoutNavigationRender.test.ts",
    "server/sharingMonitorCourse360Branding.test.ts",
    "server/sitePagesCourse360Domain.test.ts",
    "server/siteSettingsPixelExclusion.test.ts",
    "server/socialContentRouter.test.ts",
    "server/starterTrialVisibility.test.ts",
    "server/staticServerDomain.test.ts",
    "server/stripeCheckoutReturnOrigin.test.ts",
    "server/stripeCheckoutReturnOriginProcedure.test.ts",
    "server/stripeDisputeNotificationBranding.test.ts",
    "server/stripePlansCourse360Branding.test.ts",
    "server/stripePurchaseNotificationDomain.test.ts",
    "server/stripeReturnOrigin.test.ts",
    "server/stripeRouterCourse360Checkout.test.ts",
    "server/subdomainLearnerTheme.test.ts",
    "server/subscriptionEntitlement.test.ts",
    "server/upgradePromptCheckoutOrgUrl.test.ts",
    "server/uploadCourseImageRoute.test.ts",
    "server/uploadCourseImageRouteBehavior.test.ts",
    "server/videoEditor.test.ts",
    "server/whiteLabelTierEntitlement.test.ts",
    "server/widgetRoutes.test.ts",
    "server/workshopParticipantEmailHandoff.test.ts",
    "server/workshops.test.ts",
    "server/wysiwyg-builder.test.ts",
    "server/zapier.test.ts"
  ],
  "maintenancePaths": [
    "server/course360LaunchForms360Preservation.ts",
    "server/course360MobileSyncPreservation.ts",
    "server/course360LaunchContinuationIntegrationPreservation.test.ts",
    "server/course360LaunchContinuationReviewFixPreservation.test.ts",
    "server/course360LaunchForms360Preservation.test.ts",
    "server/course360LaunchWebinarPreservation.test.ts",
    "server/course360CrossToolMobileSyncPreservation.test.tsx",
    "server/course360LandingRendering.test.ts",
    "server/course360LaunchSchoolCommerceLanding.test.tsx",
    "server/course360CrossToolMobileSync.test.tsx",
    "server/course360CrossToolMobileEditor.test.tsx"
  ],
  "helperPaths": [
    "server/course360LaunchForms360Preservation.ts",
    "server/course360MobileSyncPreservation.ts"
  ],
  "guardMetadata": {
    "server/course360LaunchForms360Preservation.ts": {
      "arrays": [
        {
          "name": "COURSE360_FORMS360_NAV_INVERSES",
          "literalSha256": "84bb3ea581e8fbf7dcd41e0883324d66bd0bdb2a7a96d17e2710ff0cc20f7913"
        },
        {
          "name": "COURSE360_FORMS360_NEW_PINS",
          "literalSha256": "344d34ab9787ae165f93c4785309e5c940921227490025da2483f233c1a49c47"
        },
        {
          "name": "COURSE360_FORMS360_HISTORICAL_STATES",
          "literalSha256": "fdb51e58af8af81a1b71968fcc7cc069928a6216aad4ba8886a9c36e491ac204"
        }
      ],
      "cases": [],
      "matchers": []
    },
    "server/course360MobileSyncPreservation.ts": {
      "arrays": [
        {
          "name": "ALLOWED_PATHS",
          "literalSha256": "17502da4921341b75c35ed286898b776a887a20d5681692767028359f76268a6"
        }
      ],
      "cases": [],
      "matchers": []
    },
    "server/course360LaunchContinuationIntegrationPreservation.test.ts": {
      "arrays": [],
      "cases": [
        {
          "callee": "describe",
          "args": [
            "\"exact be560 continuation integration preservation\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"all 1655 tracked originals exist and exact archive bytes are intact\""
          ]
        },
        {
          "callee": "it.each(COURSE360_CONTINUATION_INVERSES)",
          "args": [
            "\"$path reconstructs exact pinned be560 source with no arbitrary normalization\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "COURSE360_CONTINUATION_INVERSES"
          ]
        },
        {
          "callee": "it.each(COURSE360_CONTINUATION_INVERSES)",
          "args": [
            "\"$path rejects appended, removed and partially inverted approved bytes\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "COURSE360_CONTINUATION_INVERSES"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"actual root/school/custom-host dispatch mounts all four guest pages before tenant branching\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"normal raw verified school ingress invokes continuation before hosted-family ignore\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"generic file route count adapter cannot be bypassed by unauthorised preview query\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"all old inherited case/assertion occurrences retained without skip/todo/only additions\""
          ]
        }
      ],
      "matchers": [
        ".toHaveLength(1655)",
        ".toBe(true)",
        ".toBe(digest)",
        ".toBe(row.approvedSha256)",
        ".toBe(readFileSync(`${archive}/baseline/${row.path}`,\"utf8\"))",
        ".toBe(inventory[row.path])",
        ".toThrow()",
        ".toThrow()",
        ".toThrow()",
        ".toContain(`path=\"${route}\"`)",
        ".toBeLessThan(app.indexOf(\"const subdomain = getSubdomain();\",app.indexOf(\"function Router()\")))",
        ".toBeLessThan(source.indexOf(\"await dispatchCourse360ContinuationSchoolInbox\"))",
        ".toBeLessThan(source.indexOf('if (object.metadata?.type !== COURSE360_HOSTED_CHECKOUT_FAMILY)'))",
        ".toContain('if(req.query.preview === \"1\") {')",
        ".toContain(\"Current exact-school preview administrator required.\")",
        ".toBeLessThan(source.indexOf(\"await storageGet(file.fileKey)\"))",
        ".toBeGreaterThanOrEqual([...old.matchAll(pattern)].length)",
        ".toBe([...old.matchAll(pattern)].length)"
      ]
    },
    "server/course360LaunchContinuationReviewFixPreservation.test.ts": {
      "arrays": [],
      "cases": [
        {
          "callee": "describe",
          "args": [
            "\"strict B1-B4 correction inverse before unchanged historical preservation\""
          ]
        },
        {
          "callee": "it.each(COURSE360_REVIEW_FIX_INVERSES)",
          "args": [
            "\"$path accepts only exact approved correction and reconstructs exact sealed bytes\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "COURSE360_REVIEW_FIX_INVERSES"
          ]
        },
        {
          "callee": "it.each(COURSE360_REVIEW_FIX_INVERSES)",
          "args": [
            "\"$path rejects appended removed and partial corrected bytes\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "COURSE360_REVIEW_FIX_INVERSES"
          ]
        },
        {
          "callee": "it.each(COURSE360_REVIEW_FIX_NEW_PINS)",
          "args": [
            "\"$path pins exact additive behavior source and refuses unknown drift\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "COURSE360_REVIEW_FIX_NEW_PINS"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"retains the entire 45-record continuation pin array and exact be560 reconstruction\""
          ]
        },
        {
          "callee": "it.each([\"server/course360LaunchRepairPreservation.ts\", \"server/course360LaunchRepairIntegrationPreservation.ts\", \"server/course360LaunchCorrectiveCommercePreservation.ts\", \"server/course360LaunchOnboardingPreservation.ts\"])",
          "args": [
            "\"%s original strict guard source and literals remain byte-identical to sealed continuation\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "[\"server/course360LaunchRepairPreservation.ts\", \"server/course360LaunchRepairIntegrationPreservation.ts\", \"server/course360LaunchCorrectiveCommercePreservation.ts\", \"server/course360LaunchOnboardingPreservation.ts\"]"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"all 393 sealed inherited test sources remain byte-identical and no old case is edited\""
          ]
        }
      ],
      "matchers": [
        ".toBe(row.approvedSha256)",
        ".toBe(row.baselineSha256)",
        ".toBe(sealed)",
        ".toBe(sealed)",
        ".toBe(sealed)",
        ".toThrow()",
        ".toThrow()",
        ".toBeDefined()",
        ".toThrow()",
        ".toBe(row.approvedSha256)",
        ".toBe(current)",
        ".toThrow()",
        ".toThrow()",
        ".toContain(sealed.slice(begin, end))",
        ".toHaveLength(45)",
        ".toBe(readFileSync(`${archive}/baseline/${row.path}`, \"utf8\"))",
        ".toEqual(readFileSync(`${baseline}/${path}`))",
        ".toHaveLength(393)",
        ".toBe(inventory[path])"
      ]
    },
    "server/course360LaunchForms360Preservation.test.ts": {
      "arrays": [],
      "cases": [
        {
          "callee": "describe",
          "args": [
            "\"exact additive Forms360 menu preservation\""
          ]
        },
        {
          "callee": "it.each(COURSE360_FORMS360_NAV_INVERSES)",
          "args": [
            "\"$path restores the validated webinar checkpoint exactly\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "COURSE360_FORMS360_NAV_INVERSES"
          ]
        },
        {
          "callee": "it.each(COURSE360_FORMS360_NAV_INVERSES)",
          "args": [
            "\"$path rejects appended removed and partially inverted bytes\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "COURSE360_FORMS360_NAV_INVERSES"
          ]
        },
        {
          "callee": "it.each(COURSE360_FORMS360_NEW_PINS)",
          "args": [
            "\"$path pins new navigation behavior without allowing drift\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "COURSE360_FORMS360_NEW_PINS"
          ]
        },
        {
          "callee": "it.each(COURSE360_FORMS360_HISTORICAL_STATES)",
          "args": [
            "\"$path accepts only exact older $sha256 bytes already pinned by $pinnedBy\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "COURSE360_FORMS360_HISTORICAL_STATES"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"retains every validated original path using only the exact reviewed inverses\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"preserves all previous test bytes and both native form builders and public delivery routes\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"retains the complete previous webinar pin literals and restoration body after the additive entry overlay\""
          ]
        }
      ],
      "matchers": [
        ".toBe(row.approvedSha256)",
        ".toBe(row.baselineSha256)",
        ".toBe(inventory[row.path])",
        ".toBe(true)",
        ".toBe(original)",
        ".toBe(original)",
        ".toThrow()",
        ".toThrow()",
        ".toThrow()",
        ".toBeUndefined()",
        ".toBe(row.approvedSha256)",
        ".toBe(current)",
        ".toThrow()",
        ".toThrow()",
        ".toBe(row.sha256)",
        ".toBe(row.sha256)",
        ".toBe(historical)",
        ".toThrow()",
        ".toThrow()",
        ".toThrow()",
        ".toHaveLength(1722)",
        ".toBe(digest)",
        ".toBe(digest)",
        ".toHaveLength(401)",
        ".toBe(inventory[path])",
        ".toBe(inventory[path])",
        ".toBe(original)",
        ".toBe(true)",
        ".toBe(inventory[\"server/course360LaunchContinuationReviewFixPreservation.ts\"])"
      ]
    },
    "server/course360LaunchWebinarPreservation.test.ts": {
      "arrays": [],
      "cases": [
        {
          "callee": "describe",
          "args": [
            "\"strict additive webinar duplication preservation over 6941a458\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"keeps raw root-router bytes identical for the unchanged historical integration pins\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"supports exact already-restored root source without broadening any historical byte guard\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"mounts duplication additively while preserving all original webinar admin source lines\""
          ]
        },
        {
          "callee": "it.each(COURSE360_WEBINAR_INVERSES)",
          "args": [
            "\"$path reconstructs exact original bytes before every retained historical guard\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "COURSE360_WEBINAR_INVERSES"
          ]
        },
        {
          "callee": "it.each(COURSE360_WEBINAR_INVERSES)",
          "args": [
            "\"$path rejects appended removed and partially inverted source\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "COURSE360_WEBINAR_INVERSES"
          ]
        },
        {
          "callee": "it.each(COURSE360_WEBINAR_NEW_PINS)",
          "args": [
            "\"$path pins genuinely new behavior without blessing partial drift\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "COURSE360_WEBINAR_NEW_PINS"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"preserves all 1715 archived baseline paths with exact reviewed inverses only\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"retains every original test source byte-for-byte and the exact pinned checklist\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"keeps the entire previous correction pin arrays and restoration body unchanged after its two-line entry overlay\""
          ]
        }
      ],
      "matchers": [
        ".toBe(original)",
        ".toBe(pin.approvedSha256)",
        ".toBe(current)",
        ".not.toContain(\"webinarDuplication: webinarDuplicationRouter\")",
        ".toContain(\"webinarAdmin: webinarAdminRouter\")",
        ".toBe(current)",
        ".toBe(original)",
        ".toBe(original)",
        ".toThrow()",
        ".toThrow()",
        ".toBe(original)",
        ".toContain('import { duplicateWebinarProcedure } from \"./webinarDuplicationRouter\";')",
        ".toContain(\"duplicate: duplicateWebinarProcedure,\")",
        ".toBe(true)",
        ".toBe(row.approvedSha256)",
        ".toBe(row.baselineSha256)",
        ".toBe(inventory[row.path])",
        ".toBe(original)",
        ".toBe(original)",
        ".toThrow()",
        ".toThrow()",
        ".toBeDefined()",
        ".toThrow()",
        ".toBeUndefined()",
        ".toBe(row.approvedSha256)",
        ".toBe(current)",
        ".toThrow()",
        ".toThrow()",
        ".toHaveLength(1715)",
        ".toBe(digest)",
        ".toBe(digest)",
        ".toHaveLength(398)",
        ".toBe(inventory[path])",
        ".toBe(inventory[\"todo.md\"])",
        ".toBe(original)",
        ".toBe(original)",
        ".toBe(original)"
      ]
    },
    "server/course360CrossToolMobileSyncPreservation.test.tsx": {
      "arrays": [
        {
          "name": "handlers",
          "literalSha256": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"
        },
        {
          "name": "bindings",
          "literalSha256": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"
        },
        {
          "name": "calls",
          "literalSha256": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"
        },
        {
          "name": "extras",
          "literalSha256": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"
        },
        {
          "name": "controls",
          "literalSha256": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"
        }
      ],
      "cases": [
        {
          "callee": "describe",
          "args": [
            "\"Exact mobile source sync preservation\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"pins only five existing UI files to the independently archived 1485060f baseline\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "`${file.path}: reconstructs every old byte with unique exact reversible fragments`"
          ]
        },
        {
          "callee": "it",
          "args": [
            "`${file.path}: rejects missing, duplicated, edited, partial and outside-hunk changes in both applicable layers`"
          ]
        },
        {
          "callee": "it",
          "args": [
            "`${file.path}: keeps every save, query, disabled condition, resource and form binding exact`"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"does not normalize aliases, server code, authentication or the original fixtures\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"retains actual routed funnel identity, org-scoped picker inputs, and the server's existing legacy write guard\""
          ]
        },
        {
          "callee": "describe",
          "args": [
            "\"Actual-source landing Save controls\""
          ]
        },
        {
          "callee": "it.each([true, false])",
          "args": [
            "`${path}: renders visible compact=%s Save label and unchanged callback`"
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "[true, false]"
          ]
        }
      ],
      "matchers": [
        ".toBe(original.length)",
        ".toEqual(Object.keys(BASELINE_HASHES).sort())",
        ".toBe(BASELINE_HASHES[file.path])",
        ".toBe(file.approvedSha256)",
        ".toBe(BASELINE_HASHES[file.path])",
        ".toBe(original)",
        ".toBe(1)",
        ".toBe(1)",
        ".toBe(current)",
        ".toThrow()",
        ".toThrow()",
        ".toEqual(before.bindings)",
        ".toEqual(before.calls)",
        ".toEqual(file.path.endsWith(\"FunnelPageEditor.tsx\") ? [\"onSelectChildBlock={childId => setSelectedId(childId)}\"] : file.path.endsWith(\"SitePageBuilder.tsx\") ? [\"onClick={() => setSelectedId(null)}\"] : [])",
        ".toBe(text)",
        ".toContain('\"baselineCommit\": \"8dd13f463bfa269cd848ea48a2efdf0b35955af7\"')",
        ".toContain('expect(sha256(current)).toBe(file.approvedSha256)')",
        ".toContain('import FunnelPageEditor from \"./pages/marketing/FunnelPageEditor\"')",
        ".toContain('const landingBlockOrgInput = useMemo(() => orgId ? { orgId } : undefined, [orgId])')",
        ".toContain('getCoursesWithLandingBlocks.useQuery(landingBlockOrgInput')",
        ".toContain('getDownloadsWithLandingBlocks.useQuery(landingBlockOrgInput')",
        ".toContain('getProductsWithLandingBlocks.useQuery(landingBlockOrgInput')",
        ".toContain('await requireCourse360BuilderSchool(ctx)')",
        ".toContain('updatePage: legacyUnavailableProcedure')",
        ".toContain('Use funnel360; existing content is preserved.')",
        ".toHaveLength(1)",
        ".toBe(compact ? \"Save\" : \"Save Page\")",
        ".toHaveBeenCalledTimes(1)",
        ".toBe(\"Saving\u2026\")",
        ".toBe(true)",
        ".toHaveBeenCalledTimes(1)"
      ]
    },
    "server/course360LandingRendering.test.ts": {
      "arrays": [
        {
          "name": "next",
          "literalSha256": "e887075e6b6e4b374d8ca9f4d614802a448b0726d498769867acfff3b3cd4990"
        }
      ],
      "cases": [
        {
          "callee": "describe",
          "args": [
            "\"Course360 actual landing editor hook and avatar regressions\""
          ]
        },
        {
          "callee": "it.each([\"testimonial\", \"reviews\"])",
          "args": [
            "\"repeatedly switches same-mounted settings to/from %s without more/fewer hooks\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "[\"testimonial\", \"reviews\"]"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"edits only the newly selected review avatar while preserving quote, rating and opaque saved data\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"removes a testimonial avatar locally without clearing the saved testimonial\""
          ]
        },
        {
          "callee": "describe",
          "args": [
            "\"Course360 actual public block behavior\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"rich text checkout delegates to its real onEnroll prop instead of an out-of-scope callback\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"rich text pricing option preserves the selected option\""
          ]
        },
        {
          "callee": "it.each([\"pricing_cta\", \"cta_standalone\"])",
          "args": [
            "\"draft %s invokes optional notification exactly once and never enrollment\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "[\"pricing_cta\", \"cta_standalone\"]"
          ]
        },
        {
          "callee": "it.each([\"pricing_cta\", \"cta_standalone\"])",
          "args": [
            "\"draft %s without callback safely disables its CTA\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "[\"pricing_cta\", \"cta_standalone\"]"
          ]
        },
        {
          "callee": "it.each([\"pricing_cta\", \"cta_standalone\"])",
          "args": [
            "\"published %s keeps existing pricing-option action and saved copy\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "[\"pricing_cta\", \"cta_standalone\"]"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"propagates optional draft callback into nested columns\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"renders saved reviewer avatar, exact copy and custom card color without API calls\""
          ]
        },
        {
          "callee": "describe",
          "args": [
            "\"Course360 actual school standalone CMS page lifecycle\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"keeps the same mounted page hook-safe through loading, ready, blank SEO and error, restoring title on exit\""
          ]
        },
        {
          "callee": "describe",
          "args": [
            "\"Course360 actual CourseLanding full lifecycle\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"keeps one mounted course page hook-safe from loading to fallback to saved blocks and back\""
          ]
        },
        {
          "callee": "it.each([\"draft\", \"private\", \"archived\"])",
          "args": [
            "\"never starts checkout or free-preview enrollment for server-returned %s content\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "[\"draft\", \"private\", \"archived\"]"
          ]
        },
        {
          "callee": "describe",
          "args": [
            "\"Course360 preserved actual public/hidden checkout boundary\""
          ]
        },
        {
          "callee": "it.each([\"public\", \"hidden\"])",
          "args": [
            "\"retains direct checkout and URL pricing option for %s courses\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "[\"public\", \"hidden\"]"
          ]
        },
        {
          "callee": "describe",
          "args": [
            "\"Course360 custom-block enrollment dialogs\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"shows the existing guest checkout dialog when a custom page CTA is clicked\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"shows the existing school waitlist dialog when a custom page CTA is clicked\""
          ]
        },
        {
          "callee": "describe",
          "args": [
            "\"Course360 preserved actual enrollment dialog submissions\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"retains guest identity and URL pricing option in a mocked checkout request\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"uses the exact loaded course ID for a mocked school waitlist request\""
          ]
        }
      ],
      "matchers": [
        ".toEqual([])",
        ".not.toHaveBeenCalled()",
        ".not.toHaveBeenCalled()",
        ".toBe(data.reviews[0].avatarUrl)",
        ".toHaveBeenLastCalledWith({ ...data, reviews: [{ ...data.reviews[0], avatarUrl: \"https://assets.invalid/new.png\" }] })",
        ".not.toHaveBeenCalled()",
        ".not.toHaveBeenCalled()",
        ".toHaveBeenLastCalledWith({ ...data, avatarUrl: \"\" })",
        ".toHaveBeenCalledTimes(1)",
        ".not.toHaveBeenCalled()",
        ".toHaveBeenCalledTimes(1)",
        ".toHaveBeenCalledWith(123)",
        ".not.toHaveBeenCalled()",
        ".toContain(\"Enrollment Closed\")",
        ".toHaveBeenCalledTimes(1)",
        ".not.toHaveBeenCalled()",
        ".not.toHaveBeenCalled()",
        ".toBe(true)",
        ".toContain(\"Exact saved copy\")",
        ".toHaveBeenCalledTimes(1)",
        ".toHaveBeenCalledWith(123)",
        ".toHaveBeenCalledTimes(1)",
        ".not.toHaveBeenCalled()",
        ".toContain(\"Saved quote\")",
        ".toContain(\"Saved author\")",
        ".toBe(\"https://assets.invalid/original.png\")",
        ".toBe(\"rgb(18, 52, 86)\")",
        ".not.toHaveBeenCalled()",
        ".toBe(\"Actual school page\")",
        ".toContain(\"Exact original content\")",
        ".not.toContain(\"Do not show hidden\")",
        ".toBe(\"Course360 organization title\")",
        ".toContain(\"404\")",
        ".toBe(\"Course360 organization title\")",
        ".not.toHaveBeenCalled()",
        ".toContain(\"Exact course title\")",
        ".toBe(\"Exact course title | Actual Organization\")",
        ".toContain(\"Saved layout copy\")",
        ".not.toHaveBeenCalled()",
        ".toContain(\"Enrollment Closed\")",
        ".toBe(true)",
        ".not.toHaveBeenCalled()",
        ".toHaveBeenCalledTimes(1)",
        ".toHaveBeenCalledWith(expect.objectContaining({ contentType: \"course\", slug: \"synthetic-course\", pricingOptionId: 123, seatCount: 1 }))",
        ".toContain(\"Owner CTA\")",
        ".toContain(\"Almost there!\")",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".not.toHaveBeenCalled()",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toContain(\"This request stays with this school only.\")",
        ".not.toHaveBeenCalled()",
        ".toHaveBeenCalledTimes(1)",
        ".toHaveBeenCalledWith(expect.objectContaining({ courseSlug: \"synthetic-course\", name: \"Synthetic Guest\", email: \"synthetic-guest@example.invalid\", pricingOptionId: 123 }))",
        ".toHaveBeenCalledTimes(1)",
        ".toHaveBeenCalledWith({ productType: \"course\", productId: 42, name: \"Synthetic Admin\", email: \"synthetic-waitlist@example.invalid\", userId: 11 })"
      ]
    },
    "server/course360LaunchSchoolCommerceLanding.test.tsx": {
      "arrays": [
        {
          "name": "enrolledRows",
          "literalSha256": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"
        },
        {
          "name": "next",
          "literalSha256": "e887075e6b6e4b374d8ca9f4d614802a448b0726d498769867acfff3b3cd4990"
        }
      ],
      "cases": [
        {
          "callee": "describe",
          "args": [
            "\"actual repaired school course landing CTA\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"uses durable hosted producer from the actual saved CTA and keeps original copy\""
          ]
        },
        {
          "callee": "it.each([{ status: \"expired\", enrollmentType: \"full\" }, { status: \"active\", enrollmentType: \"free_preview\" }, { status: \"active\", enrollmentType: \"full\", expiresAt: new Date(1) }])",
          "args": [
            "\"expired/preview enrollment does not prevent upgrade or repurchase %#\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "[{ status: \"expired\", enrollmentType: \"full\" }, { status: \"active\", enrollmentType: \"free_preview\" }, { status: \"active\", enrollmentType: \"full\", expiresAt: new Date(1) }]"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"guest form and checkout-first controls remain visible with identity-proof recovery, never legacy registration\""
          ]
        }
      ],
      "matchers": [
        ".toEqual([])",
        ".toContain(\"Original owner CTA\")",
        ".toBe(\"lmsCheckoutLearner.createHostedCheckoutSession\")",
        ".toHaveBeenCalledWith(expect.objectContaining({ contentType: \"course\", slug: \"synthetic-course\", seatCount: 1 }))",
        ".toBe(\"lmsCheckoutLearner.createHostedCheckoutSession\")",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toContain(\"Your email alone never signs you in\")",
        ".toContain(\"Continue to Checkout\")",
        ".toBe(\"lmsCheckoutLearner.course360LaunchSchoolCommerceGuestCheckout\")"
      ]
    },
    "server/course360CrossToolMobileSync.test.tsx": {
      "arrays": [
        {
          "name": "empty",
          "literalSha256": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"
        },
        {
          "name": "viewports",
          "literalSha256": "a49c62d8e388db7c6239077a69afd71ebddc2b1fe55c0f2b3a6083033d0cf3fe"
        },
        {
          "name": "expected",
          "literalSha256": "0451da1ea528c8ebea93dba3360e0a1b52752f809775586266402cf7b0eae844"
        },
        {
          "name": "funnelVariants",
          "literalSha256": "26462613b13617845d8efa4fe6c457e29da99a46b2f10b86de443e6f63925eb3"
        },
        {
          "name": "matches",
          "literalSha256": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"
        }
      ],
      "cases": [
        {
          "callee": "describe",
          "args": [
            "`Actual ${name} shell mobile synchronization`"
          ]
        },
        {
          "callee": "it.each(viewports)",
          "args": [
            "\"%ipx / %s retains real controls, local drafts, ordered blocks, and the original save contract\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "viewports"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"desktop/touch transitions preserve the same mounted block editor and original desktop width\""
          ]
        },
        {
          "callee": "describe",
          "args": [
            "\"Site SEO/navigation settings and save sequencing remain native\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"Page settings Back/reopen preserves exact SEO controls and edits; Save never publishes or rewrites legacy fields\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"defers SEO until the blocks mutation resolves, then defers metadata until SEO resolves\""
          ]
        },
        {
          "callee": "describe",
          "args": [
            "`Funnel ${variant} native settings, resizer, templates, and pending save`"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"native Close block settings clears selection unlike Back, but reopening keeps the edited block\""
          ]
        },
        {
          "callee": "it.each([\"left\", \"right\"])",
          "args": [
            "\"existing %s nested selection reaches its native update callback without altering the other blocks\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "[\"left\", \"right\"]"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"desktop drag resizing and its clamps survive mobile transitions without remounting settings\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"retains template dialogs and catalog/copy/import tabs without causing save or publish mutations\""
          ]
        },
        {
          "callee": "it.each([[375, \"coarse\"], [1280, \"fine\"]] as const)",
          "args": [
            "\"%ipx / %s visible Save/Save Page becomes Saving\u2026 and prevents a duplicate pending save\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "[[375, \"coarse\"], [1280, \"fine\"]] as const"
          ]
        },
        {
          "callee": "describe",
          "args": [
            "`Actual ${name} landing builder visible save text and accessibility`"
          ]
        },
        {
          "callee": "it.each(viewports)",
          "args": [
            "\"%ipx / %s shows compact Save vs desktop Save Page while retaining the original accessible name\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "viewports"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"pending Save retains Saving page accessibility, gates double-clicks, and submits the unchanged courseId/block contract\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"real LMS landing block editing still preserves the draft across Back/reopen and saves its legacy data\""
          ]
        },
        {
          "callee": "describe",
          "args": [
            "\"Actual admin landing save JSX standalone render (pre-existing whole-shell handleSave blocker)\""
          ]
        },
        {
          "callee": "it.each(viewports)",
          "args": [
            "\"%ipx / %s preserves exact visible and accessible save text\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "viewports"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"the exact pending JSX keeps Saving\u2026 and Saving page, and disables its existing callback\""
          ]
        }
      ],
      "matchers": [
        ".not.toBeNull()",
        ".not.toHaveBeenCalled()",
        ".not.toHaveBeenCalled()",
        ".not.toHaveBeenCalled()",
        ".not.toHaveBeenCalled()",
        ".toBe(String(compact))",
        ".toBe(compact)",
        ".toBe(compact ? \"100%\" : `${desktopWidth}px`)",
        ".toBe(true)",
        ".toBe(true)",
        ".toBe(true)",
        ".toBe(compact)",
        ".toBe(true)",
        ".toBe(compact ? \"100%\" : \"\")",
        ".toBe(true)",
        ".toBe(compact ? \"30%\" : \"\")",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBe(\"/offline-site\")",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBe(name === \"Funnel\" ? \"https://preview.example.test/offline-funnel/offline-funnel-page\" : \"/offline-funnel/offline-funnel-page\")",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBe(!compact)",
        ".toBeTruthy()",
        ".toBe(false)",
        ".toBe(true)",
        ".toBe(\"true\")",
        ".toEqual([])",
        ".not.toHaveBeenCalled()",
        ".toBe(aside.id)",
        ".toBe(false)",
        ".toBe(content)",
        ".toBe(local)",
        ".toBe(\"Local-only draft survives Back\")",
        ".toHaveBeenCalledTimes(1)",
        ".not.toHaveBeenCalled()",
        ".toHaveLength(name === \"Site\" ? 3 : 1)",
        ".toEqual(expected)",
        ".toEqual([\n        { path: savePath, input: { pageId: 41, blocks: JSON.stringify(expected) } },\n        { path: \"sitePages.admin.saveSeo\", input: { pageId: 41, seoTitle: \"Original SEO title\", seoDescription: \"Original SEO description\", seoImage: \"https://assets.example.test/original.png\" } },\n        { path: \"sitePages.admin.updatePageMeta\", input: { pageId: 41, showInHeaderNav: false, showInSidebarNav: true, showInProfileNav: false, isHiddenFromNav: true } },\n      ])",
        ".toEqual([{ path: savePath, input: { id: 41, blocks: JSON.stringify(expected) } }])",
        ".toHaveBeenCalledWith({ id: 41 })",
        ".toHaveBeenCalledTimes(1)",
        ".not.toHaveBeenCalled()",
        ".toBe(untouchedPage)",
        ".toEqual(name === \"Site\" ? { pageId: 41 } : { id: 41 })",
        ".toBe(true)",
        ".toBe(\"100%\")",
        ".toBe(false)",
        ".toBe(false)",
        ".toBe(`${desktopWidth}px`)",
        ".toBe(false)",
        ".toBe(\"true\")",
        ".toBe(local)",
        ".toBe(\"Draft across responsive transitions\")",
        ".toHaveBeenCalledTimes(1)",
        ".not.toHaveBeenCalled()",
        ".toEqual([])",
        ".toEqual([\"false\", \"true\", \"false\", \"true\"])",
        ".toBeTruthy()",
        ".toBe(true)",
        ".toEqual([])",
        ".toBe(title)",
        ".toBe(description)",
        ".toBe(image)",
        ".toEqual([\"true\", \"false\", \"true\", \"false\"])",
        ".toHaveLength(3)",
        ".toEqual([\"sitePages.admin.saveBlocks\", \"sitePages.admin.saveSeo\", \"sitePages.admin.updatePageMeta\"])",
        ".toEqual({ pageId: 41, seoTitle: \"Unpublished SEO title\", seoDescription: \"Unpublished SEO description\", seoImage: \"https://assets.example.test/draft.png\" })",
        ".toEqual({ pageId: 41, showInHeaderNav: true, showInSidebarNav: false, showInProfileNav: true, isHiddenFromNav: false })",
        ".toEqual(sourceBlocks())",
        ".toBe(false)",
        ".toBe(original)",
        ".toBe(true)",
        ".toEqual([\"sitePages.admin.saveBlocks\"])",
        ".toHaveLength(1)",
        ".toEqual([\"sitePages.admin.saveBlocks\", \"sitePages.admin.saveSeo\"])",
        ".toEqual([\"sitePages.admin.saveBlocks\", \"sitePages.admin.saveSeo\", \"sitePages.admin.updatePageMeta\"])",
        ".toBe(false)",
        ".toBeNull()",
        ".toBe(\"false\")",
        ".toBe(\"Edited before native close\")",
        ".toBe(false)",
        ".toEqual([])",
        ".toBe(`${side}-child`)",
        ".toEqual([])",
        ".toBe(input)",
        ".toHaveLength(1)",
        ".toEqual({ id: 41, blocks: JSON.stringify(expected) })",
        ".toBe(\"288px\")",
        ".toBe(\"368px\")",
        ".toBe(\"368px\")",
        ".toBe(\"700px\")",
        ".toBe(\"240px\")",
        ".toBe(\"368px\")",
        ".toBe(\"100%\")",
        ".toBeNull()",
        ".toBe(\"368px\")",
        ".toBe(input)",
        ".toBe(\"Resized funnel local draft\")",
        ".toHaveBeenCalledTimes(1)",
        ".toEqual([])",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBe(\"Offline funnel page Template\")",
        ".toBeTruthy()",
        ".toBeGreaterThan(0)",
        ".toEqual([])",
        ".toBe(true)",
        ".toBe(pointer === \"coarse\" ? \"Save\" : \"Save Page\")",
        ".toBe(true)",
        ".toBe(\"Saving\u2026\")",
        ".toHaveLength(1)",
        ".not.toHaveBeenCalled()",
        ".toBe(false)",
        ".toBe(pointer === \"coarse\" ? \"Save\" : \"Save Page\")",
        ".toHaveBeenCalledTimes(1)",
        ".not.toHaveBeenCalled()",
        ".toHaveBeenCalledWith({ id: 41 })",
        ".not.toBeNull()",
        ".toBe(compact ? \"Save\" : \"Save Page\")",
        ".toBe(\"Save Page\")",
        ".toBe(false)",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBeTruthy()",
        ".toBe(String(compact))",
        ".toEqual([])",
        ".not.toBeNull()",
        ".toBe(\"Save\")",
        ".toBe(save)",
        ".toBe(true)",
        ".toBe(\"Saving\u2026\")",
        ".toHaveLength(1)",
        ".toEqual({ path: \"lmsAdmin.saveLandingPageBlocks\", input: { courseId: 7, blocks: fixture.landing.blocks } })",
        ".toBe(false)",
        ".toBe(save)",
        ".toBe(\"Save\")",
        ".toHaveLength(1)",
        ".not.toBeNull()",
        ".toBe(true)",
        ".toEqual([])",
        ".toBe(input)",
        ".toBe(\"Edited offline LMS landing draft\")",
        ".toHaveLength(1)",
        ".toEqual({ path: \"lmsAdmin.saveLandingPageBlocks\", input: { courseId: 7, blocks: [\n    { id: \"landing-text\", type: \"text\", data: { html: \"Edited offline LMS landing draft\", retained: { old: true } } },\n  ] } })",
        ".toBeDefined()",
        ".toHaveLength(1)",
        ".toBe(\"onClick={handleSave}\")",
        ".toBe(\"disabled={isSaving}\")",
        ".toBe(width < 1024 || pointer === \"coarse\" ? \"Save\" : \"Save Page\")",
        ".toBe(\"Save Page\")",
        ".toBe(false)",
        ".toHaveBeenCalledTimes(1)",
        ".toEqual([])",
        ".toBe(\"Saving\u2026\")",
        ".toBe(true)",
        ".not.toHaveBeenCalled()",
        ".toEqual([])"
      ]
    },
    "server/course360CrossToolMobileEditor.test.tsx": {
      "arrays": [],
      "cases": [
        {
          "callee": "describe",
          "args": [
            "\"ResponsiveEditorPanel rendered compact policy\""
          ]
        },
        {
          "callee": "it.each([\n    [375, \"coarse\", true], [768, \"coarse\", true], [980, \"coarse\", true],\n    [980, \"fine\", true], [1280, \"coarse\", true], [1280, \"fine\", false],\n    [1023, \"fine\", true], [1024, \"fine\", false],\n  ] as const)",
          "args": [
            "\"classifies %ipx / %s (including phone Desktop site) as compact=%s\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "[\n    [375, \"coarse\", true], [768, \"coarse\", true], [980, \"coarse\", true],\n    [980, \"fine\", true], [1280, \"coarse\", true], [1280, \"fine\", false],\n    [1023, \"fine\", true], [1024, \"fine\", false],\n  ] as const"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"selection opens an initially hidden overlay; Back and reopen preserve the exact mounted child draft\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"focuses Back while open, returns focus to reopen, and restores each canvas sibling's prior inert state\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"a different selection auto-opens after Back without reopening on ordinary draft rerenders\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"media changes preserve the same child state and desktop widths through compact/desktop transitions\""
          ]
        },
        {
          "callee": "it.each([288, 320, 430, 700])",
          "args": [
            "\"retains the supplied %ipx desktop width and does not hide on Escape\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "[288, 320, 430, 700]"
          ]
        },
        {
          "callee": "it.each([\"dialog\", \"listbox\", \"menu\"])",
          "args": [
            "\"Escape within a nested %s leaves the settings overlay open\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "[\"dialog\", \"listbox\", \"menu\"]"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"respects defaultPrevented Escape and ignores non-Escape keys\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"visualViewport resize/scroll update keyboard-safe height and remove every callback on unmount\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"expands the same mounted settings instance when keyboard or landscape leaves less than 260px, then returns to the canvas row\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"wraps keyboard focus within the full-viewport panel but does not override a child editor's prevented Tab\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"never expands the docked desktop panel even when the visible viewport is short\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"falls back to window height and removes the media listener\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"uses the resize fallback when matchMedia is unavailable and cleans it up\""
          ]
        },
        {
          "callee": "describe",
          "args": [
            "\"Actual shared LessonBlockEditor mobile integration\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"root selection opens settings; Back/reopen retain selection, mounted local draft, edited blocks, and controlled save snapshot\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"the existing close control clears selection instead of behaving like Back\""
          ]
        },
        {
          "callee": "it.each([\"left\", \"right\"])",
          "args": [
            "\"existing %s column child selection opens its own settings and controlled save keeps nested draft\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "[\"left\", \"right\"]"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"a new root selection opens after Back and rotation preserves the edited blocks\""
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"desktop drag resizing still works and its chosen width survives compact viewport transitions\""
          ]
        },
        {
          "callee": "describe",
          "args": [
            "\"Actual LMS landing shell mobile integration (heavy block children mocked)\""
          ]
        },
        {
          "callee": "it.each([[375, \"coarse\"], [980, \"coarse\"], [1280, \"coarse\"], [1280, \"fine\"]] as const)",
          "args": [
            "\"renders %ipx / %s, selects and edits blocks, and saves the same draft\""
          ]
        },
        {
          "callee": "it.each",
          "args": [
            "[[375, \"coarse\"], [980, \"coarse\"], [1280, \"coarse\"], [1280, \"fine\"]] as const"
          ]
        },
        {
          "callee": "it",
          "args": [
            "\"opens Page settings without block selection and keeps its SEO draft across Back/reopen\""
          ]
        }
      ],
      "matchers": [
        ".not.toBeNull()",
        ".toBe(String(compact))",
        ".toHaveBeenCalledWith(COMPACT_EDITOR_QUERY)",
        ".toBe(String(compact))",
        ".toBe(false)",
        ".toBe(compact ? \"100%\" : \"320px\")",
        ".toBe(compact)",
        ".toBe(true)",
        ".toHaveBeenCalledTimes(1)",
        ".toBe(false)",
        ".toBe(true)",
        ".toBe(aside.id)",
        ".toBe(\"false\")",
        ".toBe(false)",
        ".toBe(input)",
        ".toBe(\"Do not lose this unsaved draft\")",
        ".toHaveBeenCalledTimes(1)",
        ".not.toHaveBeenCalled()",
        ".toHaveBeenCalledTimes(1)",
        ".toBe(view.getByRole(\"button\", { name: \"Back to canvas\" }))",
        ".toBe(true)",
        ".toBe(true)",
        ".toBe(false)",
        ".toBe(view.getByRole(\"button\", { name: \"Block settings\" }))",
        ".toBe(false)",
        ".toBe(true)",
        ".toBe(view.getByRole(\"button\", { name: \"Back to canvas\" }))",
        ".toBe(false)",
        ".toBe(true)",
        ".toBe(true)",
        ".toBe(false)",
        ".toBe(true)",
        ".toBe(true)",
        ".toBe(false)",
        ".toContain(\"Draft B\")",
        ".toBe(\"false\")",
        ".toBe(false)",
        ".toBe(\"430px\")",
        ".toBe(\"true\")",
        ".toBe(false)",
        ".toBe(\"100%\")",
        ".toBe(input)",
        ".toBe(\"Retained across rotation\")",
        ".toHaveBeenCalledTimes(1)",
        ".not.toHaveBeenCalled()",
        ".toBe(1)",
        ".toBe(0)",
        ".toBe(`${desktopWidth}px`)",
        ".toBe(false)",
        ".toBeNull()",
        ".toBe(false)",
        ".toBe(true)",
        ".not.toHaveBeenCalled()",
        ".toBe(false)",
        ".toBe(true)",
        ".toBe(\"580px\")",
        ".toBe(\"200px\")",
        ".toBe(\"320px\")",
        ".toBe(\"0px\")",
        ".toHaveBeenCalledWith(type, listener)",
        ".toHaveBeenCalledWith(type, listener)",
        ".toBe(finalHeight)",
        ".toBe(\"false\")",
        ".toBe(\"true\")",
        ".toBe(\"320px\")",
        ".toBe(\"100px\")",
        ".toBe(\"false\")",
        ".toBe(input)",
        ".toBe(\"Draft survives keyboard expansion\")",
        ".toHaveBeenCalledTimes(1)",
        ".not.toHaveBeenCalled()",
        ".toBe(\"true\")",
        ".toBe(last)",
        ".toBe(last)",
        ".toBe(back)",
        ".toBe(\"false\")",
        ".toBe(\"430px\")",
        ".toBe(\"650px\")",
        ".toBe(0)",
        ".toHaveBeenCalledWith(type, callback)",
        ".toBe(\"true\")",
        ".toBe(\"false\")",
        ".toHaveBeenCalledWith(\"resize\", callback)",
        ".toBe(\"true\")",
        ".toBe(false)",
        ".toBe(\"Edited lesson draft\")",
        ".toEqual({ legacy: true })",
        ".toBe(true)",
        ".not.toHaveBeenCalled()",
        ".not.toHaveBeenCalled()",
        ".toBe(\"true\")",
        ".toBe(false)",
        ".toBe(local)",
        ".toBe(\"Mounted local-only draft\")",
        ".toHaveBeenCalledTimes(1)",
        ".not.toHaveBeenCalled()",
        ".toHaveBeenCalledWith(snapshot)",
        ".toBe(ref.current!.getBlocks())",
        ".not.toHaveBeenCalled()",
        ".not.toHaveBeenCalled()",
        ".toHaveBeenCalled()",
        ".toBeNull()",
        ".toBe(\"false\")",
        ".toBe(\"Saved in editor state\")",
        ".toBe(false)",
        ".not.toHaveBeenCalled()",
        ".toBe(`${side}-child`)",
        ".toBe(false)",
        ".toBe(input)",
        ".toBe(`Edited ${side} child draft`)",
        ".toBe(side)",
        ".toBe(\"Original lesson\")",
        ".toBe(snapshot)",
        ".toBe(snapshot)",
        ".not.toHaveBeenCalled()",
        ".toBe(false)",
        ".toBe(\"false\")",
        ".toBe(\"Desktop-site phone draft\")",
        ".toBe(\"true\")",
        ".toBe(false)",
        ".toBe(\"320px\")",
        ".not.toBeNull()",
        ".toBe(\"400px\")",
        ".toBe(\"\")",
        ".toBe(\"\")",
        ".toBe(\"100%\")",
        ".toBeNull()",
        ".toBe(input)",
        ".toBe(\"400px\")",
        ".toBe(\"Resized desktop draft\")",
        ".toHaveBeenCalledTimes(1)",
        ".not.toBeNull()",
        ".toBe(String(compact))",
        ".toBe(compact)",
        ".toBe(compact ? \"100%\" : \"288px\")",
        ".toBe(!compact)",
        ".toBe(false)",
        ".toBe(true)",
        ".not.toHaveBeenCalled()",
        ".toBe(input)",
        ".toBe(\"Edited offline landing draft\")",
        ".toHaveBeenCalledTimes(1)",
        ".toBe(7)",
        ".toBe(\"Edited offline landing draft\")",
        ".toEqual({ old: true })",
        ".not.toHaveBeenCalled()",
        ".not.toBeNull()",
        ".toBe(true)",
        ".toBe(input)",
        ".toBe(\"Unpublished SEO draft\")",
        ".not.toHaveBeenCalled()",
        ".not.toHaveBeenCalled()"
      ]
    }
  },
  "familyRows": [
    {
      "family": "Forms360",
      "path": "client/src/components/DashboardLayout.tsx",
      "expectedSha256": "d67542521a472827d29f6a01d257afe54835e68955c8a9b1c4d5a96914c2077e",
      "recordApprovedSha256": "87f30395076bb5e54911f907456d4616e94f2f117f4772a3fadd0e0e8d94e70b"
    },
    {
      "family": "Forms360",
      "path": "client/src/pages/admin/PlatformAdminPage.tsx",
      "expectedSha256": "60fe899c27107ec3ce51099967b230ae925c429a14cab21e9d9f17d344e7722e",
      "recordApprovedSha256": "6ef6819d485d22f49c633fbb44e6beffac712994ce555df878e45b29290e70c9"
    },
    {
      "family": "Forms360",
      "path": "server/course360LaunchWebinarPreservation.ts",
      "expectedSha256": "c1429dfea957bd4d6e5a44120bb9cc8daa9088b46b3a92076d0da3402700a5a2",
      "recordApprovedSha256": "ca12917cd40d7abdeeeaa8d3c6c23aaf051c7f939b13a7bf51588146e09d3a11"
    },
    {
      "family": "Webinar",
      "path": "client/src/pages/admin/WebinarsAdmin.tsx",
      "expectedSha256": "70e9e8ecb9012c5dbbb80802117dc461345d682a98ec9f200e1202ac61dece59",
      "recordApprovedSha256": "6f9038f93612ca547fce28eeb7c88818b34a33d8321d6706729ee051c4ff9616"
    },
    {
      "family": "Webinar",
      "path": "client/src/pages/admin/WebinarsPage.tsx",
      "expectedSha256": "4bc4d677538bb72efc8bc205517e65f0fe6eeb25b448feb39786e0389612f55b",
      "recordApprovedSha256": "a93dea42a5b602eda02f467884165e12e9d17af0f2abc5a8466c9a12ac742247"
    },
    {
      "family": "Webinar",
      "path": "server/course360LaunchContinuationReviewFixPreservation.ts",
      "expectedSha256": "874af6ad52219d3346107c73c2c79ff958898810258f9f3c09ac902930079677",
      "recordApprovedSha256": "a891d89fb1d36e0e980c7c4321f5daace7f787063e068baf1844adc9eaa3901c"
    },
    {
      "family": "Webinar",
      "path": "server/routers/webinarAdminRouter.ts",
      "expectedSha256": "4f52dab9d76febf4498c23aae8af97644d648e10ed76b372cbd2248b6c56b51f",
      "recordApprovedSha256": "4789f4726843b99b27a8ea8c01b73c128b6e5483675420a11fd8e38e2e1c0a3f"
    },
    {
      "family": "ReviewFix",
      "path": "server/lib/course360LaunchContinuationGuest.ts",
      "expectedSha256": "fbb71464bbc44cc8e69f6c38b9f4429c718c4b6b17ba75e7ac52379c778e9d73",
      "recordApprovedSha256": "f81c2383dde466e220289206f89ed56e41b85338fe8745981671b5551bcba205"
    },
    {
      "family": "ReviewFix",
      "path": "server/lib/course360LaunchContinuationGuestCheckout.ts",
      "expectedSha256": "7c69b93618b9f4bf0f002a737c8479b711d64689960176f63f7947d128a22c60",
      "recordApprovedSha256": "35808a67e50850fd5417ab5e8ea6960738fd8fbcbee747c80ed806e00c84314d"
    },
    {
      "family": "ReviewFix",
      "path": "server/lib/course360LaunchContinuationGuestDownload.ts",
      "expectedSha256": "ba23f7e3dd4a3fcd1b620f745b5009c0b40ac0b19a7007ff16b85618625b2473",
      "recordApprovedSha256": "853b5ecb11991c0e72da032b737be7fe48cb4b9e71698ec78b934b18692cf1ae"
    },
    {
      "family": "ReviewFix",
      "path": "server/lib/course360LaunchContinuationConsentAuthority.ts",
      "expectedSha256": "ce1ad61b8cd99e5f2259eda81c58887044a245b3fe9cb2534e914597272623e7",
      "recordApprovedSha256": "99fab1e669078473019ad42a2449f86d6fe71e9c6ec3ff37646919d29e4034fb"
    },
    {
      "family": "ReviewFix",
      "path": "server/course360LaunchContinuationPreservation.ts",
      "expectedSha256": "2f8a4b08020c1d3b8d6c1a4445a0a55acc4cb377265266908019cbec5beb055a",
      "recordApprovedSha256": "ab7e43be2d10d0fc5eb2da44d80d7398976557b65997339954bd85eccd442ea7"
    },
    {
      "family": "Continuation",
      "path": "client/src/App.tsx",
      "expectedSha256": "fba8ddbafed9499076ab249d52935511478071b37d45a57f3ee7961a013b4b1e",
      "recordApprovedSha256": "999e346cb76fe4260972e3f4e1f521cfe8fd841dc2e35280bcb3f214c96c699d"
    },
    {
      "family": "Continuation",
      "path": "client/src/components/Course360AppSkuSelector.tsx",
      "expectedSha256": "44d00ec3ff4a05397c9930b9212dc4f75ff1e8f719254ac4a9b4af360c75154a",
      "recordApprovedSha256": "08d65d040b9b2353f0f71efc18c73f04164002f20f3b18373c715ad0bcc1efa3"
    },
    {
      "family": "Continuation",
      "path": "client/src/components/Course360CrossToolCheckout.tsx",
      "expectedSha256": "08c32b2d3d0f31b19d67c5f72b9bdd1962ae54a97406c5ea296bfdea845c413f",
      "recordApprovedSha256": "a867952a267fed8a176f5017dc9dae0090bda511be0fb5c448504ebd9b8ea331"
    },
    {
      "family": "Continuation",
      "path": "client/src/pages/CreatorDashboardPage.tsx",
      "expectedSha256": "6fc51de5775538b9acd5fcaa845782419215e4cd2531bd4d26526bc1ccc5760a",
      "recordApprovedSha256": "0aa61cb28a6f48eefa5ea4a7063314d232024e00c967f9ffa56227a422bc7ea9"
    },
    {
      "family": "Continuation",
      "path": "client/src/pages/CreatorLandingPage.tsx",
      "expectedSha256": "21a0761a02554a4961ce91e037412e2aff9e56cecbf5b5ab8176ce31a5952b0d",
      "recordApprovedSha256": "7fba6710c601a9025b4aefb3ef9f66a2b670ed0b08abd5ab3fbc5e0b20af4a5e"
    },
    {
      "family": "Continuation",
      "path": "client/src/pages/StudioLandingPage.tsx",
      "expectedSha256": "01361f9a4dfbcc58454ca08bc4da58702055bec71bc8f99daaa6e22878cb0ccb",
      "recordApprovedSha256": "1978c26c501f3e982bc07af33a4e786e6db4bcf76b9bc2095b8b854f5130df03"
    },
    {
      "family": "Continuation",
      "path": "client/src/pages/auth/RegisterPage.tsx",
      "expectedSha256": "8c84ecdc0e96d4a7110fa4df5cf590d8d0f380252e448389bafab1686fef748d",
      "recordApprovedSha256": "9b82f56adf54da25457a9e3da599daa5e7f4623cb95fba1c6d787e1d675e51f5"
    },
    {
      "family": "Continuation",
      "path": "client/src/pages/lms/CourseLanding.tsx",
      "expectedSha256": "6a3449f75a84f322a9b5018e629f1740f5c35f17d6ae391d8e2ed87e0b29bc54",
      "recordApprovedSha256": "fb2d0911c180996627d9b18b09f0985e07606d4c02159858e6dbf04f332d9573"
    },
    {
      "family": "Continuation",
      "path": "client/src/pages/profile/BillingPage.tsx",
      "expectedSha256": "bad71bd8673cc5b6e4cc419ed83311105d2c03e9371fdd30e5266e3110cb6ec8",
      "recordApprovedSha256": "7062fea8bca4299e3988f3a0f9847205a483b3ae8524ed2c8d593e37a6632484"
    },
    {
      "family": "Continuation",
      "path": "client/src/quiz-creator/components/EditorToolbar.tsx",
      "expectedSha256": "57873eb97b9b35d2e1b72e5d66d9f2252ccfe59c7e7cb234ea2318f480b30c5b",
      "recordApprovedSha256": "4237fb61f4067b6b318fe71a7aee25d21dca82c372418ffb60331bc24d02c463"
    },
    {
      "family": "Continuation",
      "path": "drizzle/schema.ts",
      "expectedSha256": "070d11e01b7026711a72875fef11c7a9d9d1c56c335031122ec633973dddeef8",
      "recordApprovedSha256": "a65fea9029e5193b196de50f7fd68ea71c1a1db7436a338f895d858d8eb7bdd5"
    },
    {
      "family": "Continuation",
      "path": "server/course360AccountSetupEntry.test.tsx",
      "expectedSha256": "1a82a5d0ceb2cdfdde61c627145f7831af59862f1f8fa683bb7e8d0ff406486a",
      "recordApprovedSha256": "dbd31a7e0ad2ea6bdd4b3b6d5dbd6774f2ad5c877243ead263f228a8cf0d79b4"
    },
    {
      "family": "Continuation",
      "path": "server/course360AppAccessUi.test.tsx",
      "expectedSha256": "0e655c2a2cc520e4e92a2a7663d35c9ebadde420af0a3a59ad63e6ff244c14bf",
      "recordApprovedSha256": "327f7144e72e2453397b27869c328a6d639a5ee181f05359ae29748dcf797888"
    },
    {
      "family": "Continuation",
      "path": "server/course360AppBillingRoutes.test.ts",
      "expectedSha256": "d5ddaa49d0a0f143e034f9aa2471d96083a69a66ea4b33282c2c2748693be865",
      "recordApprovedSha256": "342616920645780c51801bab63cafbf64732e801297b7fe68e011a446a394ec2"
    },
    {
      "family": "Continuation",
      "path": "server/course360BillingRepairs.test.ts",
      "expectedSha256": "4dbb3f6ca4ef2eecc28913723748d8d9d55725b5bc86ffdeb79aeb8e805138cf",
      "recordApprovedSha256": "817af39bf16aaaf3fcc5715aeb3e6cd568069f7f1c157759effa78d1c57df51c"
    },
    {
      "family": "Continuation",
      "path": "server/course360CreatorEditor.test.tsx",
      "expectedSha256": "25d090f186d2cc70a7f2fc133604b2f9f06587a103a528464863598488b9c775",
      "recordApprovedSha256": "64cef8195b443504bcfe0777a789cefaa6033b06d7249b2987475c6ec25bc767"
    },
    {
      "family": "Continuation",
      "path": "server/course360CrossToolAccountSetupUi.test.tsx",
      "expectedSha256": "6c6bc91fc2a86311bbfc39565c397458da54db622831a8b999abc889be72b911",
      "recordApprovedSha256": "350c11606b72a5cb40c53170594700c3921946c5ca70604437cfff68577806c5"
    },
    {
      "family": "Continuation",
      "path": "server/course360CrossToolCaller.test.ts",
      "expectedSha256": "6b9c19f21473e2ca35d5e0c9a5a77481546d1f1756209e67d0735d5b11d5a94b",
      "recordApprovedSha256": "747977a8cdaa29085115aa5d788d3a3f2a18bacc45c96045b92ea97fb55e3e5f"
    },
    {
      "family": "Continuation",
      "path": "server/course360CrossToolCheckoutUi.test.tsx",
      "expectedSha256": "d4a65f4abb35962ca887d4e907366225d5a21f1b009c1251ab47cb7dbc5a6f4b",
      "recordApprovedSha256": "9fdcfa536a957dc4a9e9c50700d3c0d597d1c835806d9abdde556d0e5ab94825"
    },
    {
      "family": "Continuation",
      "path": "server/course360CrossToolHomepageOrder.test.tsx",
      "expectedSha256": "864457b0fc4c9877389b7e3ba57e0b4775ab75a153d24183b9964a5d05710182",
      "recordApprovedSha256": "725c534dfe9af8baea0569530066a856511b3690e652bfdbf7f3ce804543f9d9"
    },
    {
      "family": "Continuation",
      "path": "server/course360CrossToolMarketing.test.tsx",
      "expectedSha256": "65a98792ec895980869c84a94708034da0c3211edfe3037cc71a1b49ab0abde8",
      "recordApprovedSha256": "a518427c29f36622b78f26c7ad925f4e10d9fa71266a67c4e24b2fff8026129a"
    },
    {
      "family": "Continuation",
      "path": "server/course360CrossToolProcedures.ts",
      "expectedSha256": "22850f00a6f8ac7eeb0b29e3b07f9960a13ae8a9d83a8f2313b9878e00483a33",
      "recordApprovedSha256": "f67060067b491eb530b35b27835be414b2fcb2e6a1e7aa9d8ab5553da68e4576"
    },
    {
      "family": "Continuation",
      "path": "server/course360LandingRendering.test.ts",
      "expectedSha256": "9139ec794891432d5f9039416d8f7fefce6d6e65dec0742d3addcb4d0b805833",
      "recordApprovedSha256": "fbac2ffd1d7bbaf8aba45688c88b63e0eff92d6d75509ea60cc9b40bd2507689"
    },
    {
      "family": "Continuation",
      "path": "server/course360LaunchCorrectiveCommercePreservation.test.ts",
      "expectedSha256": "694706cad62edbb889e7cdfe33e8cc8c6bfc3786514ff1e45b8c07ed565013d9",
      "recordApprovedSha256": "ae735102df28b6e18ddc5164c463653f4b4360b9a3b1c432f67ed50b00a04a16"
    },
    {
      "family": "Continuation",
      "path": "server/course360LaunchOnboardingCaller.test.ts",
      "expectedSha256": "9a7ff0bf5263e0dca13cb82fbed7092b15226880aa7209bc0c7cb22322323a00",
      "recordApprovedSha256": "5c86a5d2f324949837111af4d1d2b4763d65e6368782f513438a43c3c82c4dd0"
    },
    {
      "family": "Continuation",
      "path": "server/course360LaunchPaidToolsOffers.test.tsx",
      "expectedSha256": "5df4d262d0a466fde30bd011218d3cae85134e59b683642914e55bb11baae9fa",
      "recordApprovedSha256": "6d06a3fb6209654c32ae0cd3fec544b18da5456392223423138e5c3cc0520efc"
    },
    {
      "family": "Continuation",
      "path": "server/course360LaunchPaidToolsToolbar.test.tsx",
      "expectedSha256": "270f13b0c1fb22eb73f370e710cc66623593264b0dca36b1d29f80b08e8213b3",
      "recordApprovedSha256": "865004ee1fbcea2c3f4d094f483ab83a83160ec7ef883ab130cc55028f2216fc"
    },
    {
      "family": "Continuation",
      "path": "server/course360LaunchRepairPreservation.test.ts",
      "expectedSha256": "08dfb093cd459357d0060b8e9b79f8fd0b662d4f54f5d4a32a7124ba0755544a",
      "recordApprovedSha256": "f7a2371ac5512a4426e100c1eb405be513e5275e5a9a4420e6648adc6271d37a"
    },
    {
      "family": "Continuation",
      "path": "server/course360LaunchSchoolCommerceLanding.test.tsx",
      "expectedSha256": "3e0ef7363a00f36caebb21066fa642e454d1ecd27a6f643ad1da5830a2c287e5",
      "recordApprovedSha256": "d88d670a15873ef1e425152d990014ec90ef83383f18a1368cc71ffc3a21ff9a"
    },
    {
      "family": "Continuation",
      "path": "server/course360LaunchSchoolCommerceRouters.test.ts",
      "expectedSha256": "1e93db32f0880427ad93c2e3156af19fa52677b78857b1df3183a94631e6c256",
      "recordApprovedSha256": "1e84ca12ba8bcd1851565a6723517cee7c64f18097b164a46c8102c7b80aa092"
    },
    {
      "family": "Continuation",
      "path": "server/course360SchoolStripeWebhook.ts",
      "expectedSha256": "ba7535aa6ccbc20d5ac407c3888b94aca9aa2404d0c61a46940f3174b42eee47",
      "recordApprovedSha256": "86e3e51b9cec303d772c6b73d02fb2f1987f0b55bbecb7d36e3be44dac6387a2"
    },
    {
      "family": "Continuation",
      "path": "server/db.ts",
      "expectedSha256": "7f659d460a5c3de3312c074eefb78ab394f1b3377e40e73eec6bba6c4397deed",
      "recordApprovedSha256": "494f20092c134529b0a1801a9368e8c240a1e71d3bed8509444495e2a90c6eb7"
    },
    {
      "family": "Continuation",
      "path": "server/digitalDownloadRoutes.ts",
      "expectedSha256": "c56c77a1fd32480c4bd89cfe89063682052b7bf5aeb41dafb76d50c5af264cd6",
      "recordApprovedSha256": "5c0c71c874a73fc3026ae92dead9319fe1b29b618b41796b8f074da37dff7eb2"
    },
    {
      "family": "Continuation",
      "path": "server/lib/course360CrossToolFulfillment.ts",
      "expectedSha256": "0e7d86ed9e664e1668f771af554d1bc7e8b15fbe75dd1ea83e246f02dd6afa16",
      "recordApprovedSha256": "f6ee08ce406af7dd4f87e30cb4b1e7895ec9ee5d25975aeaefd831ef2c19bf53"
    },
    {
      "family": "Continuation",
      "path": "server/lib/course360PaymentLedger.test.ts",
      "expectedSha256": "226d830b04eb670027bb66a6df38a65c048ef0fd9bea17f354e9997ff00647d0",
      "recordApprovedSha256": "fea86e7352ce403e8050b8676e7439238367b39dd008fdde259991804ab331d6"
    },
    {
      "family": "Continuation",
      "path": "server/lib/course360PaymentLedger.ts",
      "expectedSha256": "5ce285b50442b6297323083a935268ec5268c1cb97749fa2e79843836f2afdb0",
      "recordApprovedSha256": "32861c34b326fd02044927eae320fdb9597389ecd61ad03b21ba4fbb28c281ae"
    },
    {
      "family": "Continuation",
      "path": "server/quizMakerRouter.ts",
      "expectedSha256": "a80b10dc49ee898115cc2aac895ae92e7dd7202a657d7ead0542102b8091e700",
      "recordApprovedSha256": "1d1e843c84f036cddb0b10803656bef2c477325f67826b2ace4c25fd38ac6f20"
    },
    {
      "family": "Continuation",
      "path": "server/routers.ts",
      "expectedSha256": "6981d72a3e3d969bf3139776b0fceadacf4b0e0da9492a5748e99513324802a0",
      "recordApprovedSha256": "02e09e0eece3ed03e1fe7835a43ce10ac9ed04c2a2268ec333ceae3c9fe32e1d"
    },
    {
      "family": "Continuation",
      "path": "server/routers/downloadsRouter.ts",
      "expectedSha256": "4e68ffb30c75ef29b347d50e07f245f7f9b163b9547626331c849680336c1e98",
      "recordApprovedSha256": "5cf3add1881e98fc25c3778cbf6dde17d64a5a478a748562786423c7144787be"
    },
    {
      "family": "Continuation",
      "path": "server/routers/lmsCheckoutRouter.ts",
      "expectedSha256": "c875a16107841eedc9fa50edbb2a7186cedf9f466187f18ad1c6f67c279cc011",
      "recordApprovedSha256": "4fd0bad19b586246f2e3a37c0a785ebb7a139d056a52c8fb331a12b299f54bf7"
    },
    {
      "family": "Continuation",
      "path": "server/routers/orgMergeRouter.ts",
      "expectedSha256": "86577dc3ee14b71c53f4a8b034ad159a7bde74889b645e0320401269ff6f6825",
      "recordApprovedSha256": "30dcecdff81d1a4bafb039f618694f3333feac924b309c846b4274d11c7f941c"
    },
    {
      "family": "Continuation",
      "path": "server/routers/platformImportRouter.ts",
      "expectedSha256": "7db6ab8fa64cdf11aa7e628ddc5aa449306a3c360fef610a0e261b649cb98fd4",
      "recordApprovedSha256": "a50b22695b2860d159b370fd7858210e8bec8c6f10d62e84b2c538713104252a"
    },
    {
      "family": "Continuation",
      "path": "server/stripeRouter.ts",
      "expectedSha256": "07d96c40b1f0ea244aba97446f0246c8448207f559282a274b8fec508fd18d60",
      "recordApprovedSha256": "bce0f317c6a11ef3f11a5d928d7ab1b65f411b66148bdcbef5e26fa7350ac58d"
    },
    {
      "family": "Continuation",
      "path": "server/stripeWebhookRoutes.ts",
      "expectedSha256": "246fe18a181d5611e7fad775ab3113e5ea03184be8c127208233372451fdc49d",
      "recordApprovedSha256": "bf3f2aa09167b2790e25829bd2836104e59adf77c504fab3ebb71d29557d9a87"
    },
    {
      "family": "Continuation",
      "path": "todo.md",
      "expectedSha256": "a694968a42ca9be5d5bde7a792ab5a2ab361c9db4f715a9daaccd1a611f5f20f",
      "recordApprovedSha256": "ccf40f8b2dad49630213c65f0db1faf64b982598a0051fed19565c6579cacc18"
    },
    {
      "family": "RepairIntegration",
      "path": "client/src/components/DashboardLayout.tsx",
      "expectedSha256": "7f0dafcad5b50a0104ddbd443708cf6413789efe72614a3de21e060b22c6b9e1",
      "recordApprovedSha256": "d67542521a472827d29f6a01d257afe54835e68955c8a9b1c4d5a96914c2077e"
    },
    {
      "family": "RepairIntegration",
      "path": "client/src/pages/WebinarWatchPage.tsx",
      "expectedSha256": "3a16b325d684f2dece0208ca5850567130b14f88498ead40e289331626aa2a9c",
      "recordApprovedSha256": "77dd56f1f41202b13e5b864dae0c23992f61f9947d527f42cf4a41ddb4c887bc"
    },
    {
      "family": "RepairIntegration",
      "path": "client/src/pages/auth/MagicLinkVerifyPage.tsx",
      "expectedSha256": "74364923e97a9551bdc3a560b8004d93e507530f0391e77f3837afe74a50b3d9",
      "recordApprovedSha256": "f40bbfa1501e086b7561f7e7aac44745e37d9910cc7a23375062deddebf1e529"
    },
    {
      "family": "RepairIntegration",
      "path": "client/src/pages/lms/StudentLogReportsPage.tsx",
      "expectedSha256": "66f505b997dce3ecfb2f025de655510617124b51db613e8ebdce44b09bc459bd",
      "recordApprovedSha256": "7afe4217b16db23665346d0b3f0fba99ed7ffe87fe9ea1142ebc93342b113c52"
    },
    {
      "family": "RepairIntegration",
      "path": "course360LaunchRepair.vitest.config.ts",
      "expectedSha256": "3b9ebc4ace20e895963ff477d7b3f86332b49688afecef5a866354787be037d0",
      "recordApprovedSha256": "e96ac888ce5b23e692fb586f570653d970914bd05ed8136e312cd7a13970a4bc"
    },
    {
      "family": "RepairIntegration",
      "path": "server/course360CreatorSchoolPublish.test.ts",
      "expectedSha256": "5e91186cded24bb69de832ba8014aa011c953c5739003fdc14e3014da46b82fc",
      "recordApprovedSha256": "2e7288c34d3c574b7cb22c970d53b87ba16ba95a46012fb5f946ebc2f6f95f51"
    },
    {
      "family": "RepairIntegration",
      "path": "server/course360CreatorSchoolPublishProcedures.ts",
      "expectedSha256": "1057aa9f7736abc8e723af88ec6d87066ac0ab901c4b966c271e278ab241f19f",
      "recordApprovedSha256": "8d269e8e7bef156359acc50dbdadc527a4cb45d75ac84b9304f4eae32574129e"
    },
    {
      "family": "RepairIntegration",
      "path": "server/course360CrossToolOffers.test.ts",
      "expectedSha256": "2fa3b86fb721ede31bc49dcdfff98a48d9838f3725ed476b24f9ffdfc0af31e8",
      "recordApprovedSha256": "5fb4365e6de84417ecc732e7aaef3624532530eaecec0f3b772ab72d70987512"
    },
    {
      "family": "RepairIntegration",
      "path": "server/course360CrossToolProcedures.ts",
      "expectedSha256": "936a054973ffb8e6c45daae93207a477a9a41f290a5b9d26c6d137420e499cc5",
      "recordApprovedSha256": "22850f00a6f8ac7eeb0b29e3b07f9960a13ae8a9d83a8f2313b9878e00483a33"
    },
    {
      "family": "RepairIntegration",
      "path": "server/course360LandingRendering.test.ts",
      "expectedSha256": "30a6d36b7059c9cabd8b5d657a1e76ecf56caff3dbc6edcf315a6e88c09d4718",
      "recordApprovedSha256": "9139ec794891432d5f9039416d8f7fefce6d6e65dec0742d3addcb4d0b805833"
    },
    {
      "family": "RepairIntegration",
      "path": "server/course360LaunchOnboardingTestDb.ts",
      "expectedSha256": "f2fd6d797a870d0b10770990872723dd3c36b7c08992d060566d2c73471b6ac6",
      "recordApprovedSha256": "8030028724e8c0c770a58d42b98da58aa77c23a06852319536c409d86b49b989"
    },
    {
      "family": "RepairIntegration",
      "path": "server/course360LaunchTenantIdentity.test.ts",
      "expectedSha256": "b47184fdc20b66abd91f854b20236042dcb1a1cc38d33d31b4b031ad122f868f",
      "recordApprovedSha256": "d2e10caffb9892954a9998bd3b77ddd6ef8a5dfba0e72b9ec0d75303bf00a465"
    },
    {
      "family": "RepairIntegration",
      "path": "server/course360NativeCompletionGate.test.ts",
      "expectedSha256": "8487575b3b327e6ef0d5f39098e086cbf04abd93e4a9385f03620c1b80818f7b",
      "recordApprovedSha256": "b48a849c718f52d5e0a604c0a6ebeba9e305bad08a270b8becab05a0065e899d"
    },
    {
      "family": "RepairIntegration",
      "path": "server/courseVisibilityEntitlement.test.ts",
      "expectedSha256": "03f6235b93caba7332253bb26c27e5c1aa57420c57b8ec2eccf5b52a1f428a55",
      "recordApprovedSha256": "e87836f68dfbf25b499462d86d52fb6ddcd25d084698d17a6ad6c502c2c8388f"
    },
    {
      "family": "RepairIntegration",
      "path": "server/db.ts",
      "expectedSha256": "ddf4842a8c6a247ac65897a80e56ebfac17299db184cb4361d4cf6d93912585d",
      "recordApprovedSha256": "7f659d460a5c3de3312c074eefb78ab394f1b3377e40e73eec6bba6c4397deed"
    },
    {
      "family": "RepairIntegration",
      "path": "server/inlineLessonRequiredQuizCompletion.test.ts",
      "expectedSha256": "bdbbe8c050ab1397f60af2e2b58c2f4fd4c67b022d56269ca93770b39161a803",
      "recordApprovedSha256": "83f5bc0c5d813556dc3157b6e61e199525ae8668e28fec6514055cc14539a5bb"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lessonProgressConcurrency.test.ts",
      "expectedSha256": "870650ae1570028558c113dbdb56617982b768b9f93884c49a3283745c3efd57",
      "recordApprovedSha256": "4465f82dfd56446ac1d550200284d8fc07543f8aa5135c9be7895cbe4480f3c0"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lib/aiCourseGeneratorEntitlement.ts",
      "expectedSha256": "3ce0d5bd072e64dbc9dada477f1ca83f2cd49d8c7260f637b2325292e4440cce",
      "recordApprovedSha256": "8ac6b05c85a6a06f2085d53a0e3b2353f63359e724e93bbab336fc5a680a3554"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lib/course360CrossToolFulfillment.ts",
      "expectedSha256": "353ac01cd04356894f6c52c67589a4697649452b07be3ae49501a07a71202bf5",
      "recordApprovedSha256": "0e7d86ed9e664e1668f771af554d1bc7e8b15fbe75dd1ea83e246f02dd6afa16"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lib/course360LaunchAuthTestDb.ts",
      "expectedSha256": "e71953a638eb44189368a15fd58ba78346218c5f00a9b054c7499a5927e1b2c2",
      "recordApprovedSha256": "6e1f504306885fe370d181644c6565f7014711b2e13c2f89b882a60cd997f3ed"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lib/course360LaunchReadiness.ts",
      "expectedSha256": "22a5bf9ff1ffb44d976bb436dca65810c5f49ae298cab44a49242dbd2c8b75dd",
      "recordApprovedSha256": "19a406599363ad8043c3009993e4a3e58b5279904efc4e40da051e3e4af3a239"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lib/course360LaunchReadinessRecovery.ts",
      "expectedSha256": "11b4d1a5e34c5d82f5198d00b14e103f3c0b28460c061653a65e84c1138276e9",
      "recordApprovedSha256": "ca4defbf28128f0f4f1050c68175dcf9a296a9638d397e1a0aa9bd44cf842168"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lib/course360LaunchReadinessRuntime.ts",
      "expectedSha256": "c15586a4bf6363fd3cadad7e66400fe6a4a944363545724c8f0d73d5de6039f3",
      "recordApprovedSha256": "46236dd0730da567abfd41e287e05bd12e576003c96eccbee39a1f0f2584f409"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lib/course360LaunchReadinessSchema.ts",
      "expectedSha256": "fcaf0cfee0240d9c52d8739163d99dcd4f20c33f071536cd13b3a54282a084a0",
      "recordApprovedSha256": "ab2bb4b0b3fcb054c2fc639d8117648722d61e43044dd25b3309c6bff0aa40e3"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lib/course360LaunchTenantSecurity.ts",
      "expectedSha256": "7b7c5811296f6353c8d321b729fa42c3648ad5b095e300d530faf0fe66b695fe",
      "recordApprovedSha256": "0576160faba440870a4eaa97fce2c9e3ac99821c79b16f0e812de2f6387c1281"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lib/course360PaymentIngress.test.ts",
      "expectedSha256": "67422eae92adbc0c7bc516c484c061d4416439aecdb09350637c54ffe71362a0",
      "recordApprovedSha256": "2d2198c9ab3a398902f15f40c487c07a81538e5a001d81368c3cab439d4b6b70"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lib/emailCampaignAbTestEntitlement.ts",
      "expectedSha256": "035272897320ce3445ab7989bf89e9384d89e238cae7b7b43a2b2ae54a94fcd4",
      "recordApprovedSha256": "ca7ab447e31ac37ae95e7b426fd7303cb4a05a937e4b5069bb37ee31efb9ad37"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lib/emailWorkflowEngine.ts",
      "expectedSha256": "a4858204bc5a63fa7ff7cb6a90b9e078ee656a621173960859f704494a8499e0",
      "recordApprovedSha256": "96edcaf1ebcfd47d64d660566de273ce84d42728160a40061effb5f9cb574b2a"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lib/fulfillBookvaultOrder.ts",
      "expectedSha256": "34b79009b6868a51e404b76a7d5d25d8c359d869d45e89a2af59033dc9f2fb04",
      "recordApprovedSha256": "b2b7cfe3090363307146e584a649ce1597a16c81803049b4dd15c3c99df8d8f2"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lib/fulfillPrintfulOrder.ts",
      "expectedSha256": "7d4e3de39719cedcc34ce061bdb8806e3d6ca8213544d5f9c3fb943a13f92c62",
      "recordApprovedSha256": "96819da4afb787f84e8d7885672bcbc8c5c99eb4aab416dc7425470c341267ec"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lib/fulfillPrintifyOrder.ts",
      "expectedSha256": "d143b6fd700139638a9f06b106b31ecf433994f309e28d5c9573b7e50ff3f865",
      "recordApprovedSha256": "a262c42c4edf7b8808d8d54363594546a2dab82194dd112d30a4fc54f07b6df5"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lib/mockExamEntitlement.ts",
      "expectedSha256": "b35fd4779e8b54f11e7cf088fae901dfd899affb5f73cc93a40155d2a9eefe4f",
      "recordApprovedSha256": "3101fd05980c51ef83e64813834f1ee3a558427bceb77a8cf7e0ccec68af5341"
    },
    {
      "family": "RepairIntegration",
      "path": "server/lmsRouter.ts",
      "expectedSha256": "7056cc1477128d3ad6d95c36bf114eb53df23684180e08a46a07a73058e4ff3f",
      "recordApprovedSha256": "0bf284e4ab052cd684652b4c79d953fdab03b5544a14e5d6c878e7e32913f593"
    },
    {
      "family": "RepairIntegration",
      "path": "server/quizMakerRouter.ts",
      "expectedSha256": "71ff1b1327a46020d7e7b660de4b9a97c5a934fe71da909254ab26c97ca99efa",
      "recordApprovedSha256": "a80b10dc49ee898115cc2aac895ae92e7dd7202a657d7ead0542102b8091e700"
    },
    {
      "family": "RepairIntegration",
      "path": "server/routers.ts",
      "expectedSha256": "f321f82e63f9f2f1669f10abae49ed8c17fa2c9db3a2582efa146f3cd34efc69",
      "recordApprovedSha256": "6981d72a3e3d969bf3139776b0fceadacf4b0e0da9492a5748e99513324802a0"
    },
    {
      "family": "RepairIntegration",
      "path": "server/routers/adminUserRouter.ts",
      "expectedSha256": "1d218542ea18ae3460c1c566b3e8de457166e8e9638f348dbd7a5a8fd7e62f7d",
      "recordApprovedSha256": "1160b2f3c82ac9e91c75a90f24a8ad55e962dfa49cfcff12caffb28a217e3190"
    },
    {
      "family": "RepairIntegration",
      "path": "server/routers/downloadsRouter.ts",
      "expectedSha256": "a5d0dcd0aecc6b64af3c9531a2cec2c3be4ba1f0445c89e65aa9abd3eb7f16ec",
      "recordApprovedSha256": "4e68ffb30c75ef29b347d50e07f245f7f9b163b9547626331c849680336c1e98"
    },
    {
      "family": "RepairIntegration",
      "path": "server/routers/emailCampaignRouter.ts",
      "expectedSha256": "321ba5b260f6eaf7c4e4e39a087f56a1683799e74853e32aa5f30fd2ff3ecfad",
      "recordApprovedSha256": "d7fa49be97988657dd6ccc2786588b740978dd36e0145fd6667db91efdbe6664"
    },
    {
      "family": "RepairIntegration",
      "path": "server/routers/lmsAdminRouter.ts",
      "expectedSha256": "85787d6c51a91c1e58b64a96ad6dfb133a22f20407c26011c050176583c198c8",
      "recordApprovedSha256": "b475c494bf060c19f050f3fa28b723b63664e30412c1b67776d8d17745e9543c"
    },
    {
      "family": "RepairIntegration",
      "path": "server/routers/lmsCourseBuilderRouter.ts",
      "expectedSha256": "b25b6235413b481a16b75b45f0c240e7d634e3abe27c3b3996a7d1a84a82a4f3",
      "recordApprovedSha256": "765704cb21006eeb6d7f4b4b2a633d8d1c325a63bf09ef1c300d1d8b2745888e"
    },
    {
      "family": "RepairIntegration",
      "path": "server/routers/lmsEnrollmentAdminRouter.ts",
      "expectedSha256": "088d934adafba28248e77db7ebb7cf3c0ac1a321dda5be35f32b9e34e44068ce",
      "recordApprovedSha256": "0dc9374bf3377d27f4084d9a7a055c3bb24b028c5abb930c883a509b4de3499a"
    },
    {
      "family": "RepairIntegration",
      "path": "server/routers/lmsRouter.ts",
      "expectedSha256": "d1a3778f02318f007c8d3857f9bca0f7e0e70ffc0ded8bc6b36bf5413e55980b",
      "recordApprovedSha256": "ff9b92e981125189e6c0f3438d4fe83e4539895e83d359e3d6343fff7af19c53"
    },
    {
      "family": "RepairIntegration",
      "path": "server/stripeWebhookRoutes.ts",
      "expectedSha256": "5c1a3a4e29a2745b127f1119358c1d0f5465333d132d13391faf673bfa346cb4",
      "recordApprovedSha256": "246fe18a181d5611e7fad775ab3113e5ea03184be8c127208233372451fdc49d"
    },
    {
      "family": "RepairIntegration",
      "path": "server/teachificPayRouter.ts",
      "expectedSha256": "f90749333880fefa6e0ba44fa3c98c3044e7013ae26e8024f5e814734842269f",
      "recordApprovedSha256": "d3ace285678b9fe3002600efb1980f361417b78b45f8210d7c337106f86aa65c"
    },
    {
      "family": "Repair",
      "path": "client/src/components/DashboardLayout.tsx",
      "expectedSha256": "400c76fef40748fd7ea4c3f0e17132523768b3124100d27493408d5639ee3650",
      "recordApprovedSha256": "d67542521a472827d29f6a01d257afe54835e68955c8a9b1c4d5a96914c2077e"
    },
    {
      "family": "Repair",
      "path": "client/src/components/OrgSwitcher.tsx",
      "expectedSha256": "a77f38129cd9023d76822573fd686f7c6d26cbcc619feb6685eade62d9d39d23",
      "recordApprovedSha256": "2ab5ca29832cbbe1c1f1043b1d11d68f63539e7394a4be093cf0c416e4c12735"
    },
    {
      "family": "Repair",
      "path": "client/src/hooks/useOrgScope.ts",
      "expectedSha256": "9f3a766bd8ea98870f3dd53bdafe9b191234fa7ce01f7503f2548c7675b3cd73",
      "recordApprovedSha256": "983250e7b6d83ea5ccb3d6b2b4f57fbd376b296c59d7a10fed5b60676e14c662"
    },
    {
      "family": "Repair",
      "path": "client/src/lib/course360AppLoginReturn.ts",
      "expectedSha256": "7e6ca18abfda6873ad6dd5b5ff6092483711833010460df2bc6e9216f42724dd",
      "recordApprovedSha256": "d904846c779c1e1470f0a2966fe70c1c6bb48b0839576a93a90c2d4eff539bf2"
    },
    {
      "family": "Repair",
      "path": "client/src/pages/CreatorLandingPage.tsx",
      "expectedSha256": "483bf964c346f665020fb6999a658a06ba9ced0920452873694a78f610712fd5",
      "recordApprovedSha256": "21a0761a02554a4961ce91e037412e2aff9e56cecbf5b5ab8176ce31a5952b0d"
    },
    {
      "family": "Repair",
      "path": "client/src/pages/QuizCreatorLandingPage.tsx",
      "expectedSha256": "1b84554c6eb70d69b10472fbe73a4219bb661d2dd38ccd32ece903360eb0291a",
      "recordApprovedSha256": "b32973f3698e2104674f02d49d5c13b540be068a2a0fb8eecb520e3793fcfddc"
    },
    {
      "family": "Repair",
      "path": "client/src/pages/StudioLandingPage.tsx",
      "expectedSha256": "f01c494420445254b36be672dfb140e6e5d3c632d70fc1a7a5bc1ba24bfc8476",
      "recordApprovedSha256": "01361f9a4dfbcc58454ca08bc4da58702055bec71bc8f99daaa6e22878cb0ccb"
    },
    {
      "family": "Repair",
      "path": "client/src/pages/WebinarWatchPage.tsx",
      "expectedSha256": "3a16b325d684f2dece0208ca5850567130b14f88498ead40e289331626aa2a9c",
      "recordApprovedSha256": "77dd56f1f41202b13e5b864dae0c23992f61f9947d527f42cf4a41ddb4c887bc"
    },
    {
      "family": "Repair",
      "path": "client/src/pages/admin/AdminOrgsPage.tsx",
      "expectedSha256": "9387b3ab8333ba4e2242862a650876f987e6ce353f95c6d45b578cc28e85071b",
      "recordApprovedSha256": "b799d862fe4625fee70e86e1a0ef24911f99d3f5df36d74f6625b890a3162b09"
    },
    {
      "family": "Repair",
      "path": "client/src/pages/admin/PlatformAdminPage.tsx",
      "expectedSha256": "b463d2e41b4bda10faf53c6afe00ca0cdeefccae858e0f1a3a13a45f075470f8",
      "recordApprovedSha256": "60fe899c27107ec3ce51099967b230ae925c429a14cab21e9d9f17d344e7722e"
    },
    {
      "family": "Repair",
      "path": "client/src/pages/auth/LoginPage.tsx",
      "expectedSha256": "53ce01686ec0211f1d009cf05f0e6022fd1b8c1c09464e6726734de3e69c3138",
      "recordApprovedSha256": "bdb19887a324a2f0f8f83a4a8588eb77b9d21f6d69d0a9f28b0fa0f21bf1b21a"
    },
    {
      "family": "Repair",
      "path": "client/src/pages/auth/MagicLinkVerifyPage.tsx",
      "expectedSha256": "74364923e97a9551bdc3a560b8004d93e507530f0391e77f3837afe74a50b3d9",
      "recordApprovedSha256": "f40bbfa1501e086b7561f7e7aac44745e37d9910cc7a23375062deddebf1e529"
    },
    {
      "family": "Repair",
      "path": "client/src/pages/lms/CourseLanding.tsx",
      "expectedSha256": "1963eeaa788c2f526f3d189615ba04a2107b6c0a1158a51a5ad75a8aee2089c0",
      "recordApprovedSha256": "6a3449f75a84f322a9b5018e629f1740f5c35f17d6ae391d8e2ed87e0b29bc54"
    },
    {
      "family": "Repair",
      "path": "client/src/pages/lms/CoursePlayer.tsx",
      "expectedSha256": "23e8b4092900fe23c433f089c8eea4c6497ea364760815187b51f3479696c084",
      "recordApprovedSha256": "be317714fccf12f49a7f777e538dece15544c03f8cd3d736a94ea4e66ed8109c"
    },
    {
      "family": "Repair",
      "path": "client/src/pages/lms/CoursePlayerPage.tsx",
      "expectedSha256": "4438b37db91b3800aa632ce70868defa01a78a3ca77514ab2d8ca6642658f871",
      "recordApprovedSha256": "ee73c558432374ca389fae7d59d619b3f24fa4764613c87e2ff98dd6fe893f11"
    },
    {
      "family": "Repair",
      "path": "client/src/pages/lms/LmsDashboardPage.tsx",
      "expectedSha256": "71107cb762dc3961dde24c626a1703edbbaf95c7bd5a84c408dfe4a3a44db7b0",
      "recordApprovedSha256": "e0062fee5dc28eb84a34db1eed32355b30e77197cca189abb4bc02dbe4e7bc57"
    },
    {
      "family": "Repair",
      "path": "client/src/pages/lms/SchoolMyCoursesPage.tsx",
      "expectedSha256": "2d16329ae56d9c64ccd736065b33cf08fca7e5bd851400769544a181be2f6090",
      "recordApprovedSha256": "59f56bcf1491eae73fd99a4d40212f34f6d00bd01a0a83499062a920e3bb7bc0"
    },
    {
      "family": "Repair",
      "path": "client/src/pages/lms/StudentLogReportsPage.tsx",
      "expectedSha256": "66f505b997dce3ecfb2f025de655510617124b51db613e8ebdce44b09bc459bd",
      "recordApprovedSha256": "7afe4217b16db23665346d0b3f0fba99ed7ffe87fe9ea1142ebc93342b113c52"
    },
    {
      "family": "Repair",
      "path": "client/src/quiz-creator/components/EditorToolbar.tsx",
      "expectedSha256": "11f0c4cfcb612ab9c58cd815332f63be9c210bd78d93caa12caa786a522668a4",
      "recordApprovedSha256": "57873eb97b9b35d2e1b72e5d66d9f2252ccfe59c7e7cb234ea2318f480b30c5b"
    },
    {
      "family": "Repair",
      "path": "client/src/quiz-creator/components/LicenseManager.tsx",
      "expectedSha256": "6b8fd2a6e18f99f7d8ecca2751a3dd106127e3f18c88ce716d2f6e34dc362c0c",
      "recordApprovedSha256": "bee1516dee817db877090462ac0bf5962f2048f078e7cb9e75470d3d8780edc8"
    },
    {
      "family": "Repair",
      "path": "client/src/quiz-creator/store/quizStore.ts",
      "expectedSha256": "6e59978308bc93d99b26d97973b9298b54f2a2ae43a2d7b682001fbc6215d7d3",
      "recordApprovedSha256": "5f0a60d4b48a9fa9ae260a70223b280bdbd68895181b2eb03e2f5971d2283850"
    },
    {
      "family": "Repair",
      "path": "drizzle/schema.ts",
      "expectedSha256": "cffbd5f604fd5c3c469c9fd94fed118540feb731c978e3b5c70c92f5589de56f",
      "recordApprovedSha256": "070d11e01b7026711a72875fef11c7a9d9d1c56c335031122ec633973dddeef8"
    },
    {
      "family": "Repair",
      "path": "server/_core/context.ts",
      "expectedSha256": "164860f46d02ac99c8e6016280e361a30c0924f9db6c31e9066e757fafe3217e",
      "recordApprovedSha256": "38406259bc9e6fe4d67f1ee6977d64aa3d3d59bc080a65b3a230de045a332eb6"
    },
    {
      "family": "Repair",
      "path": "server/_core/cookies.ts",
      "expectedSha256": "bd60780beccefe7cbd6c451b47cd8688677de24c88d1ef88e35acd9130d9b882",
      "recordApprovedSha256": "1a051cfcd80c0959fcceac31035e3be80d3611d6ac61307f1fe9eb5c47d728b5"
    },
    {
      "family": "Repair",
      "path": "server/_core/index.ts",
      "expectedSha256": "1d4056fd77aaf9b8974141e75e7d924bbafcf5ab10356f1c0fba4a8de5d15237",
      "recordApprovedSha256": "7e1ecc268e5991983c3fc4cfdb85272dfe1ed17b3e77616d7bf6f065b219a16a"
    },
    {
      "family": "Repair",
      "path": "server/_core/oauth.ts",
      "expectedSha256": "34b81c59ccb1bf7a6ea19dd103720870971d7f7b61498fe6e03b3b2b117b1339",
      "recordApprovedSha256": "6830f4e4db22b6c46747dd5c50350de302b40abf819a02bb2b4ca2f4863617c1"
    },
    {
      "family": "Repair",
      "path": "server/_core/sdk.ts",
      "expectedSha256": "7cc7537220ff15f1bcdd66e07b1c933059120319f64fa66e9bc94a1d134b729f",
      "recordApprovedSha256": "b1703ca6230259f539385bdf999a59ac311d29533f933c2c97334abd848f19c1"
    },
    {
      "family": "Repair",
      "path": "server/auth.logout.test.ts",
      "expectedSha256": "253f4a050743093300aa70fc0072f5fbd46cfba96ecfd1d52d434fbe7dcfb54a",
      "recordApprovedSha256": "6d145e105ea0ff3bb0f4a3ad20978e44fde46396b56cdd54799597485d66491c"
    },
    {
      "family": "Repair",
      "path": "server/certificateIssuanceOrgScope.test.ts",
      "expectedSha256": "71f57760be8718135113d6ff668e9be1baa017fea63f0668dacb9da511e36c10",
      "recordApprovedSha256": "546a767e71cd5e716db05122e9ff7f2412a0393b06fa509f1d270c692b0100a4"
    },
    {
      "family": "Repair",
      "path": "server/contentRoutes.ts",
      "expectedSha256": "cd61f57c1968361e18dbab9bfe56c111495db4cd87dec367878dff894efd5a49",
      "recordApprovedSha256": "ee09f0a3cd1e70e2ed1fbeafdc39ba30a5df147ca0131e15f2bd8fc0988fba3e"
    },
    {
      "family": "Repair",
      "path": "server/course360BillingAccessRepairs.test.ts",
      "expectedSha256": "00249f47c7ccec145a3d658242f8b40617ebc5b3ee25b93ceba4e401b3b77586",
      "recordApprovedSha256": "7f0a9e0f76ce5bbc0f9bda54d4fc00c63beacf3a50051e35d8acfcb6fd5cfc12"
    },
    {
      "family": "Repair",
      "path": "server/course360BillingRepairs.test.ts",
      "expectedSha256": "4cfb2024496b301ecae99473e315709e1168fd0ed2b0ea0c6c371137ebd1896c",
      "recordApprovedSha256": "4dbb3f6ca4ef2eecc28913723748d8d9d55725b5bc86ffdeb79aeb8e805138cf"
    },
    {
      "family": "Repair",
      "path": "server/course360CreatorSchoolPublish.test.ts",
      "expectedSha256": "5e91186cded24bb69de832ba8014aa011c953c5739003fdc14e3014da46b82fc",
      "recordApprovedSha256": "2e7288c34d3c574b7cb22c970d53b87ba16ba95a46012fb5f946ebc2f6f95f51"
    },
    {
      "family": "Repair",
      "path": "server/course360CreatorSchoolPublishProcedures.ts",
      "expectedSha256": "1057aa9f7736abc8e723af88ec6d87066ac0ab901c4b966c271e278ab241f19f",
      "recordApprovedSha256": "8d269e8e7bef156359acc50dbdadc527a4cb45d75ac84b9304f4eae32574129e"
    },
    {
      "family": "Repair",
      "path": "server/course360CrossToolMobilePreservation.test.ts",
      "expectedSha256": "0b02a6165bae2ecdab3577f69424cc6026b94da7d5abeca27d1ce4b2c64bf962",
      "recordApprovedSha256": "d6b50797dd94c78740f451d20935fdab263a9b8b6155e11f83d2f7d929123663"
    },
    {
      "family": "Repair",
      "path": "server/course360CrossToolOffers.test.ts",
      "expectedSha256": "b0c1e84aefebdd4a96385791b39dc9b5003cccbef8ebfa504adbfb3334c0b76c",
      "recordApprovedSha256": "5fb4365e6de84417ecc732e7aaef3624532530eaecec0f3b772ab72d70987512"
    },
    {
      "family": "Repair",
      "path": "server/course360CrossToolProcedures.ts",
      "expectedSha256": "936a054973ffb8e6c45daae93207a477a9a41f290a5b9d26c6d137420e499cc5",
      "recordApprovedSha256": "22850f00a6f8ac7eeb0b29e3b07f9960a13ae8a9d83a8f2313b9878e00483a33"
    },
    {
      "family": "Repair",
      "path": "server/course360CrossToolTrademarkConsistency.test.ts",
      "expectedSha256": "833bbd82176496df48fb67abf9dc55bef02300a2003035dad66c8fa51a7ab900",
      "recordApprovedSha256": "c208b7665d114e7d35db7456b79ce05759d9040e0aae3c05e6597f01744121c3"
    },
    {
      "family": "Repair",
      "path": "server/course360LandingRendering.test.ts",
      "expectedSha256": "30a6d36b7059c9cabd8b5d657a1e76ecf56caff3dbc6edcf315a6e88c09d4718",
      "recordApprovedSha256": "9139ec794891432d5f9039416d8f7fefce6d6e65dec0742d3addcb4d0b805833"
    },
    {
      "family": "Repair",
      "path": "server/course360NativeCompletionGate.test.ts",
      "expectedSha256": "8487575b3b327e6ef0d5f39098e086cbf04abd93e4a9385f03620c1b80818f7b",
      "recordApprovedSha256": "b48a849c718f52d5e0a604c0a6ebeba9e305bad08a270b8becab05a0065e899d"
    },
    {
      "family": "Repair",
      "path": "server/course360SchoolStripeWebhook.ts",
      "expectedSha256": "da490a4216f724098a82ac8e93934cbd9b429ea5bca1e25a01a4fdce35e380f2",
      "recordApprovedSha256": "ba7535aa6ccbc20d5ac407c3888b94aca9aa2404d0c61a46940f3174b42eee47"
    },
    {
      "family": "Repair",
      "path": "server/course360WebhookLifecycleRepair.test.ts",
      "expectedSha256": "0fcc8ffcbcb3bfce9d102ee28113375b75690d2657c3c4a4b06cba479995831b",
      "recordApprovedSha256": "9e0582010acc3eed33603d1b12b4fb5bac91e45824d1b2a53cf75d39f7b4d173"
    },
    {
      "family": "Repair",
      "path": "server/courseVisibilityEntitlement.test.ts",
      "expectedSha256": "03f6235b93caba7332253bb26c27e5c1aa57420c57b8ec2eccf5b52a1f428a55",
      "recordApprovedSha256": "e87836f68dfbf25b499462d86d52fb6ddcd25d084698d17a6ad6c502c2c8388f"
    },
    {
      "family": "Repair",
      "path": "server/customAuthRouter.ts",
      "expectedSha256": "0e5f21bc71da70a619c7ded051782115a942d1171d47eb1c4349e307398ef1f3",
      "recordApprovedSha256": "bc01265c175924a612421ff6faa63a8625874c6c8f1e755a3d8909bb48b02a15"
    },
    {
      "family": "Repair",
      "path": "server/db.ts",
      "expectedSha256": "65b9837171bbbe7dfd4d95d876faf3fb272f5fcb110e4a44c075863d43177d5a",
      "recordApprovedSha256": "7f659d460a5c3de3312c074eefb78ab394f1b3377e40e73eec6bba6c4397deed"
    },
    {
      "family": "Repair",
      "path": "server/digitalDownloadRoutes.ts",
      "expectedSha256": "c503bb84ba931e55ecd1cb4a84e4808498b8797b395e034bff74f9648a418268",
      "recordApprovedSha256": "c56c77a1fd32480c4bd89cfe89063682052b7bf5aeb41dafb76d50c5af264cd6"
    },
    {
      "family": "Repair",
      "path": "server/emailCampaignsRouter.ts",
      "expectedSha256": "1699ab14bd358dfd3dbcb7a6049418bb06722594f413321fce7b7f44b7093714",
      "recordApprovedSha256": "eefb7b1223a868f60a701279975a5abd332abf50bafe85db42ccd98725e904ea"
    },
    {
      "family": "Repair",
      "path": "server/emailTemplates.ts",
      "expectedSha256": "e7dd5b7cc72c9e724a867dd23f40dc8bd70a0beedcdf85051b625a62d87f771c",
      "recordApprovedSha256": "ba075bc22d27457243acff1b5150e598e79b877d538ac1f96ab133b851b77d68"
    },
    {
      "family": "Repair",
      "path": "server/inlineLessonRequiredQuizCompletion.test.ts",
      "expectedSha256": "bdbbe8c050ab1397f60af2e2b58c2f4fd4c67b022d56269ca93770b39161a803",
      "recordApprovedSha256": "83f5bc0c5d813556dc3157b6e61e199525ae8668e28fec6514055cc14539a5bb"
    },
    {
      "family": "Repair",
      "path": "server/lessonProgressConcurrency.test.ts",
      "expectedSha256": "870650ae1570028558c113dbdb56617982b768b9f93884c49a3283745c3efd57",
      "recordApprovedSha256": "4465f82dfd56446ac1d550200284d8fc07543f8aa5135c9be7895cbe4480f3c0"
    },
    {
      "family": "Repair",
      "path": "server/lib/aiCourseGeneratorEntitlement.ts",
      "expectedSha256": "3ce0d5bd072e64dbc9dada477f1ca83f2cd49d8c7260f637b2325292e4440cce",
      "recordApprovedSha256": "8ac6b05c85a6a06f2085d53a0e3b2353f63359e724e93bbab336fc5a680a3554"
    },
    {
      "family": "Repair",
      "path": "server/lib/course360CrossToolCatalog.ts",
      "expectedSha256": "d1b7784f392e398fe54d975b2855dcb343bdbab9abaa6532f5bda3602eb5cb21",
      "recordApprovedSha256": "3b0af2d34ab8ba4996596055438cdbc28e673da11165fa0ee86af34a6534e188"
    },
    {
      "family": "Repair",
      "path": "server/lib/course360CrossToolFulfillment.ts",
      "expectedSha256": "4f4463afff392aef7ed9a475548ad2077b264f1820f8ffc4333e57df07be92e5",
      "recordApprovedSha256": "0e7d86ed9e664e1668f771af554d1bc7e8b15fbe75dd1ea83e246f02dd6afa16"
    },
    {
      "family": "Repair",
      "path": "server/lib/course360CrossToolOnboardingReadiness.ts",
      "expectedSha256": "1ba4fa67601b26dce72139bb2d99b4d377051da249f8400c885ea74120da7ca8",
      "recordApprovedSha256": "e284c61d2222341c67d6261300503d7389d22c04cdf06b62bfbcad37e9812d8e"
    },
    {
      "family": "Repair",
      "path": "server/lib/course360HostedCheckout.ts",
      "expectedSha256": "dacc86da308453bee71d3ebe44d939a1747de57495d067d6f2195fca7aa020de",
      "recordApprovedSha256": "6c7f6130a0f8dbaee12ce824a56264205b491b1703c0966e0deba04705a650b2"
    },
    {
      "family": "Repair",
      "path": "server/lib/course360HostedCheckoutReconciliation.ts",
      "expectedSha256": "c220b55eb2508ace825ee62de6502896c5d3a848f67500e1d0e627be584f8e5c",
      "recordApprovedSha256": "81c24b6c914d7ebc5fe68a3b2907ef9be31071e044cbd4eeb2766c983e7cd1b4"
    },
    {
      "family": "Repair",
      "path": "server/lib/course360PaymentBootstrap.ts",
      "expectedSha256": "37f26ba2dc56053e3ba44bfef8face69c36bd7868bc819cbb2b82e0585fd0987",
      "recordApprovedSha256": "8dac40e73b5dce9b66cdbd39ea14261a9c7059575cc0d9fb3cf8a037fbe09574"
    },
    {
      "family": "Repair",
      "path": "server/lib/course360PaymentIngress.test.ts",
      "expectedSha256": "67422eae92adbc0c7bc516c484c061d4416439aecdb09350637c54ffe71362a0",
      "recordApprovedSha256": "2d2198c9ab3a398902f15f40c487c07a81538e5a001d81368c3cab439d4b6b70"
    },
    {
      "family": "Repair",
      "path": "server/lib/course360PaymentLedger.ts",
      "expectedSha256": "7a8969f7a8f23b63061be52810f5a52a6e079a81e383a1bbf79ee12fcb261c56",
      "recordApprovedSha256": "5ce285b50442b6297323083a935268ec5268c1cb97749fa2e79843836f2afdb0"
    },
    {
      "family": "Repair",
      "path": "server/lib/course360SchoolStripeGateway.ts",
      "expectedSha256": "66ebcba35e4c8546c5f35b083e25b461bd2ce9bb93bc04ed7b928f60d93383a5",
      "recordApprovedSha256": "ba34fb318734e8a2db8a407472094960267a8bf340e0cb29d22a74f8b46dfd9e"
    },
    {
      "family": "Repair",
      "path": "server/lib/courseVisibilityEntitlement.ts",
      "expectedSha256": "05ba5a713d2e2defb82184d46305d4a2741f60c8693e87f578e815a63856e464",
      "recordApprovedSha256": "a8a5908453e9e9cf74b0cea419253ad234a28fbcaa689b2a3f5a27ffbdb86115"
    },
    {
      "family": "Repair",
      "path": "server/lib/emailCampaignAbTestEntitlement.ts",
      "expectedSha256": "035272897320ce3445ab7989bf89e9384d89e238cae7b7b43a2b2ae54a94fcd4",
      "recordApprovedSha256": "ca7ab447e31ac37ae95e7b426fd7303cb4a05a937e4b5069bb37ee31efb9ad37"
    },
    {
      "family": "Repair",
      "path": "server/lib/emailWorkflowEngine.ts",
      "expectedSha256": "1486b2d41742decd0d087261e569d7404579226ce28181fa1b81eb7c4fb6ac76",
      "recordApprovedSha256": "96edcaf1ebcfd47d64d660566de273ce84d42728160a40061effb5f9cb574b2a"
    },
    {
      "family": "Repair",
      "path": "server/lib/enrollmentAccess.ts",
      "expectedSha256": "6f1b33028f74f9a361869eff925cfc36d6723ac7b3fb616da9561d3d153ced2b",
      "recordApprovedSha256": "e690a1b9a6499dad5c18af7e54f2eb572b8693bc31eab9f0133bb81b43c1014d"
    },
    {
      "family": "Repair",
      "path": "server/lib/fulfillBookvaultOrder.ts",
      "expectedSha256": "34b79009b6868a51e404b76a7d5d25d8c359d869d45e89a2af59033dc9f2fb04",
      "recordApprovedSha256": "b2b7cfe3090363307146e584a649ce1597a16c81803049b4dd15c3c99df8d8f2"
    },
    {
      "family": "Repair",
      "path": "server/lib/fulfillPrintfulOrder.ts",
      "expectedSha256": "7d4e3de39719cedcc34ce061bdb8806e3d6ca8213544d5f9c3fb943a13f92c62",
      "recordApprovedSha256": "96819da4afb787f84e8d7885672bcbc8c5c99eb4aab416dc7425470c341267ec"
    },
    {
      "family": "Repair",
      "path": "server/lib/fulfillPrintifyOrder.ts",
      "expectedSha256": "d143b6fd700139638a9f06b106b31ecf433994f309e28d5c9573b7e50ff3f865",
      "recordApprovedSha256": "a262c42c4edf7b8808d8d54363594546a2dab82194dd112d30a4fc54f07b6df5"
    },
    {
      "family": "Repair",
      "path": "server/lib/funnel360Scope.ts",
      "expectedSha256": "e34c349b7353f40c3e64a14f78faab9b2b6a2531acd98e41e2b063a07aea5255",
      "recordApprovedSha256": "63bc7c8035126079ef51c5cb07308d60ecdeb58cd20e86183e566f1612df8539"
    },
    {
      "family": "Repair",
      "path": "server/lib/mockExamEntitlement.ts",
      "expectedSha256": "b35fd4779e8b54f11e7cf088fae901dfd899affb5f73cc93a40155d2a9eefe4f",
      "recordApprovedSha256": "3101fd05980c51ef83e64813834f1ee3a558427bceb77a8cf7e0ccec68af5341"
    },
    {
      "family": "Repair",
      "path": "server/lms.test.ts",
      "expectedSha256": "8956f8c4de86cb4d6fafa359dfba75f9b67e4c33f34594f66ee12853b23b826b",
      "recordApprovedSha256": "75ff7421840377560696501285831b3c329eec1236f514f02d2a6e4b0ccda898"
    },
    {
      "family": "Repair",
      "path": "server/lmsDb.ts",
      "expectedSha256": "33dd3d2de032d0ce2f3edf08f3c95c9509a9c68888ca454734230b51a388167c",
      "recordApprovedSha256": "458226392f52c07b9736b389e8b9233fa4454ef2582553f59d941eb5661886d9"
    },
    {
      "family": "Repair",
      "path": "server/lmsInlineCmeSurveyRouter.test.ts",
      "expectedSha256": "608e6c3a1434f5dea9adf505c67d2b948f060383f8aa0ac1faadd33efc8ec541",
      "recordApprovedSha256": "a9a99a3dabf2cbe90c611d177d90a690547e536b6e7cc5a035c6e97cf986b02c"
    },
    {
      "family": "Repair",
      "path": "server/lmsRouter.ts",
      "expectedSha256": "5a9e45e1d6c84b82b96767ee723594b1b431e03ed0c27bcb774c89f5a9d49c26",
      "recordApprovedSha256": "0bf284e4ab052cd684652b4c79d953fdab03b5544a14e5d6c878e7e32913f593"
    },
    {
      "family": "Repair",
      "path": "server/orgAccountLifecycle.test.ts",
      "expectedSha256": "1623d18c57228ab7d8413dd284d33e94b7507aaff4edc2d2c9eaba9fddd92b9a",
      "recordApprovedSha256": "29ae6f5f67d0a39381e9666b7d975e0796cadaf4b0e3d81dfe8cc533749ca919"
    },
    {
      "family": "Repair",
      "path": "server/organizationTransactionalEmailRouting.test.ts",
      "expectedSha256": "c56cd20d98b3942ae23553dd4f1c44d3114ca48482f337eecc3fd5f11e0fbe6f",
      "recordApprovedSha256": "2d6149c98af7235b20b7bdb233c7ffa1151c921a480e7748d8cd0958576aee2a"
    },
    {
      "family": "Repair",
      "path": "server/quizMaker.test.ts",
      "expectedSha256": "e2014d98466dc9a417f7e8328432573a2bcd0cb69016365cf3d5df736fcf0e64",
      "recordApprovedSha256": "de2324791447266d788084226a66014c99062a02d956af8c545a4e67b11c1130"
    },
    {
      "family": "Repair",
      "path": "server/quizMakerFeatures.test.ts",
      "expectedSha256": "07c149513d2b6b90b7d6b4b02a11fef69ad09195ac105927420c0cef20a66452",
      "recordApprovedSha256": "65e911718ed6e01ccdaeae4400d5755830472e25bba15dc8f691336702394074"
    },
    {
      "family": "Repair",
      "path": "server/quizMakerPublish.test.ts",
      "expectedSha256": "ac0611d8f55f2926a5b1f41bd66fcc1daafbdc7b344fc520841e143f570b302a",
      "recordApprovedSha256": "3428be43699772b8c01eac811e4d133e7c6082e8a0e43f6e693a483af7bce59f"
    },
    {
      "family": "Repair",
      "path": "server/quizMakerRouter.ts",
      "expectedSha256": "71ff1b1327a46020d7e7b660de4b9a97c5a934fe71da909254ab26c97ca99efa",
      "recordApprovedSha256": "a80b10dc49ee898115cc2aac895ae92e7dd7202a657d7ead0542102b8091e700"
    },
    {
      "family": "Repair",
      "path": "server/routers.ts",
      "expectedSha256": "16e5c4ccc0d8ecdd0af21750a22158a9397b8bb1203f2746fb88b59760279dd2",
      "recordApprovedSha256": "6981d72a3e3d969bf3139776b0fceadacf4b0e0da9492a5748e99513324802a0"
    },
    {
      "family": "Repair",
      "path": "server/routers/adminUserRouter.ts",
      "expectedSha256": "15bf2c2a4d9bb0df49cb6f4135afb9646318365e347cb1ba25a393ce73014147",
      "recordApprovedSha256": "1160b2f3c82ac9e91c75a90f24a8ad55e962dfa49cfcff12caffb28a217e3190"
    },
    {
      "family": "Repair",
      "path": "server/routers/downloadsRouter.ts",
      "expectedSha256": "3d41d2bb53ae06f5e34000ea2e4f5ddb507e9c07ac72950a6815cf64dab90516",
      "recordApprovedSha256": "4e68ffb30c75ef29b347d50e07f245f7f9b163b9547626331c849680336c1e98"
    },
    {
      "family": "Repair",
      "path": "server/routers/emailCampaignRouter.ts",
      "expectedSha256": "fa7a3c05a24781284e3538840beefa8aaa15fd990a16b615f83335c69961aa80",
      "recordApprovedSha256": "d7fa49be97988657dd6ccc2786588b740978dd36e0145fd6667db91efdbe6664"
    },
    {
      "family": "Repair",
      "path": "server/routers/emailWorkflowRouter.ts",
      "expectedSha256": "3d075d843baa40faa09147a63f15d38dddf60073c8649ca300ae836e51c092bb",
      "recordApprovedSha256": "132c4816173f0febf998a1edf83826de53f1c8cfda6550dc92223d8e5a2281d0"
    },
    {
      "family": "Repair",
      "path": "server/routers/lmsAdminRouter.ts",
      "expectedSha256": "9978e71170f2bc670c1193b0011166181f438958d86ecb424195f03f91d6a7b1",
      "recordApprovedSha256": "b475c494bf060c19f050f3fa28b723b63664e30412c1b67776d8d17745e9543c"
    },
    {
      "family": "Repair",
      "path": "server/routers/lmsCheckoutRouter.ts",
      "expectedSha256": "5f800818849fca0d796578471e62ae0fe5c56a32b749f1d701b47832471bfed0",
      "recordApprovedSha256": "c875a16107841eedc9fa50edbb2a7186cedf9f466187f18ad1c6f67c279cc011"
    },
    {
      "family": "Repair",
      "path": "server/routers/lmsCourseBuilderRouter.ts",
      "expectedSha256": "733e8987a4928d1128c6acaa914c918a00548ac1d39ba1f99ef5ac91981f6dd9",
      "recordApprovedSha256": "765704cb21006eeb6d7f4b4b2a633d8d1c325a63bf09ef1c300d1d8b2745888e"
    },
    {
      "family": "Repair",
      "path": "server/routers/lmsEnrollmentAdminRouter.ts",
      "expectedSha256": "1784eeeed60e0e072667e1ec5075d232586134d1af560906a983e74312de5c54",
      "recordApprovedSha256": "0dc9374bf3377d27f4084d9a7a055c3bb24b028c5abb930c883a509b4de3499a"
    },
    {
      "family": "Repair",
      "path": "server/routers/lmsHelpers.ts",
      "expectedSha256": "7463c99d4d2a832fe6112736d43ac7ed508b03e60028591a828a19c59f6349ed",
      "recordApprovedSha256": "93dda4b8db6a01b2d38fe0a9ce903d23e1218093ce6cb3495cb77e5313c0902e"
    },
    {
      "family": "Repair",
      "path": "server/routers/lmsQuizLandingRouter.ts",
      "expectedSha256": "1e27e6fa9aaef6a0b86168cbe3b0f77e3037115c209299c97cfbcd4c7b5b0bfd",
      "recordApprovedSha256": "6c81943cd16fef9383c1937588509fe7318b38368df9622595d4a4f0a4727287"
    },
    {
      "family": "Repair",
      "path": "server/routers/lmsRouter.ts",
      "expectedSha256": "7a3215bcc53e8970c0f0abf54adf23e85eb178c78b35deaf68b462b41fc2366a",
      "recordApprovedSha256": "ff9b92e981125189e6c0f3438d4fe83e4539895e83d359e3d6343fff7af19c53"
    },
    {
      "family": "Repair",
      "path": "server/sendgrid.ts",
      "expectedSha256": "4661da7b50b5c5a3b91731c5b25fcdaf991b421f4230779b56d8e9ff61422e83",
      "recordApprovedSha256": "8c6fa56f4b7826f304d872daf1c0a8d54a9627e96b3715b31c482774854672cd"
    },
    {
      "family": "Repair",
      "path": "server/stripeRouter.ts",
      "expectedSha256": "037b1acccb75ff9d01449197d61fc5b23c5ced6296fa10d5dc15b25278734e57",
      "recordApprovedSha256": "07d96c40b1f0ea244aba97446f0246c8448207f559282a274b8fec508fd18d60"
    },
    {
      "family": "Repair",
      "path": "server/stripeWebhookRoutes.ts",
      "expectedSha256": "281ae609d1547f5e8e94a04386e138b448a4b3399700c36d84fa4262136952eb",
      "recordApprovedSha256": "246fe18a181d5611e7fad775ab3113e5ea03184be8c127208233372451fdc49d"
    },
    {
      "family": "Repair",
      "path": "server/teachificPayRouter.ts",
      "expectedSha256": "2da3d658f361dfc9df421c6f0ddf200c2948efe71feeafb16b9c94754f552a5b",
      "recordApprovedSha256": "d3ace285678b9fe3002600efb1980f361417b78b45f8210d7c337106f86aa65c"
    },
    {
      "family": "Repair",
      "path": "shared/subscriptionEntitlement.ts",
      "expectedSha256": "4034b56da9bb1165976c48f6aec9f0ae9c966e45bf4673be4c37d55451cacc67",
      "recordApprovedSha256": "d053463aa6489e04b989ef801c24262de747e6831fedce16ad724ba413d80788"
    },
    {
      "family": "CorrectiveCommerce",
      "path": "client/src/pages/admin/AdminOrgsPage.tsx",
      "expectedSha256": "9387b3ab8333ba4e2242862a650876f987e6ce353f95c6d45b578cc28e85071b",
      "recordApprovedSha256": "b799d862fe4625fee70e86e1a0ef24911f99d3f5df36d74f6625b890a3162b09"
    },
    {
      "family": "CorrectiveCommerce",
      "path": "client/src/pages/admin/PlatformAdminPage.tsx",
      "expectedSha256": "b463d2e41b4bda10faf53c6afe00ca0cdeefccae858e0f1a3a13a45f075470f8",
      "recordApprovedSha256": "60fe899c27107ec3ce51099967b230ae925c429a14cab21e9d9f17d344e7722e"
    },
    {
      "family": "CorrectiveCommerce",
      "path": "server/lmsRouter.ts",
      "expectedSha256": "4ddc8c45f2c43f3aeba5cdaa33007e44d6937c857e6955099c3a8b838759db63",
      "recordApprovedSha256": "0bf284e4ab052cd684652b4c79d953fdab03b5544a14e5d6c878e7e32913f593"
    },
    {
      "family": "CorrectiveCommerce",
      "path": "server/routers/lmsRouter.ts",
      "expectedSha256": "7cac987c1672058e1e27d094324d741727faea6c74048bc03b89d81a4212a979",
      "recordApprovedSha256": "ff9b92e981125189e6c0f3438d4fe83e4539895e83d359e3d6343fff7af19c53"
    },
    {
      "family": "CorrectiveCommerce",
      "path": "server/routers/emailCampaignRouter.ts",
      "expectedSha256": "158ad7c16368fe558f2eb22b110d7090a2756609565cf88723ab59392f9b27e6",
      "recordApprovedSha256": "d7fa49be97988657dd6ccc2786588b740978dd36e0145fd6667db91efdbe6664"
    },
    {
      "family": "CorrectiveCommerce",
      "path": "server/routers/downloadsRouter.ts",
      "expectedSha256": "a5d0dcd0aecc6b64af3c9531a2cec2c3be4ba1f0445c89e65aa9abd3eb7f16ec",
      "recordApprovedSha256": "4e68ffb30c75ef29b347d50e07f245f7f9b163b9547626331c849680336c1e98"
    },
    {
      "family": "Onboarding",
      "path": "server/stripeWebhookRoutes.ts",
      "expectedSha256": "281ae609d1547f5e8e94a04386e138b448a4b3399700c36d84fa4262136952eb",
      "recordApprovedSha256": "5c1a3a4e29a2745b127f1119358c1d0f5465333d132d13391faf673bfa346cb4"
    },
    {
      "family": "Onboarding",
      "path": "server/stripeRouter.ts",
      "expectedSha256": "037b1acccb75ff9d01449197d61fc5b23c5ced6296fa10d5dc15b25278734e57",
      "recordApprovedSha256": "07d96c40b1f0ea244aba97446f0246c8448207f559282a274b8fec508fd18d60"
    },
    {
      "family": "Onboarding",
      "path": "server/sendgrid.ts",
      "expectedSha256": "4661da7b50b5c5a3b91731c5b25fcdaf991b421f4230779b56d8e9ff61422e83",
      "recordApprovedSha256": "8c6fa56f4b7826f304d872daf1c0a8d54a9627e96b3715b31c482774854672cd"
    },
    {
      "family": "Onboarding",
      "path": "server/emailTemplates.ts",
      "expectedSha256": "e7dd5b7cc72c9e724a867dd23f40dc8bd70a0beedcdf85051b625a62d87f771c",
      "recordApprovedSha256": "ba075bc22d27457243acff1b5150e598e79b877d538ac1f96ab133b851b77d68"
    },
    {
      "family": "Onboarding",
      "path": "server/lib/course360PaymentLedger.ts",
      "expectedSha256": "7a8969f7a8f23b63061be52810f5a52a6e079a81e383a1bbf79ee12fcb261c56",
      "recordApprovedSha256": "5ce285b50442b6297323083a935268ec5268c1cb97749fa2e79843836f2afdb0"
    },
    {
      "family": "Onboarding",
      "path": "server/lib/course360CrossToolFulfillment.ts",
      "expectedSha256": "4f4463afff392aef7ed9a475548ad2077b264f1820f8ffc4333e57df07be92e5",
      "recordApprovedSha256": "353ac01cd04356894f6c52c67589a4697649452b07be3ae49501a07a71202bf5"
    },
    {
      "family": "Onboarding",
      "path": "server/lib/course360CrossToolOnboardingReadiness.ts",
      "expectedSha256": "1ba4fa67601b26dce72139bb2d99b4d377051da249f8400c885ea74120da7ca8",
      "recordApprovedSha256": "e284c61d2222341c67d6261300503d7389d22c04cdf06b62bfbcad37e9812d8e"
    },
    {
      "family": "Onboarding",
      "path": "server/lib/course360CrossToolCatalog.ts",
      "expectedSha256": "d1b7784f392e398fe54d975b2855dcb343bdbab9abaa6532f5bda3602eb5cb21",
      "recordApprovedSha256": "3b0af2d34ab8ba4996596055438cdbc28e673da11165fa0ee86af34a6534e188"
    },
    {
      "family": "Onboarding",
      "path": "server/lib/funnel360Scope.ts",
      "expectedSha256": "e34c349b7353f40c3e64a14f78faab9b2b6a2531acd98e41e2b063a07aea5255",
      "recordApprovedSha256": "63bc7c8035126079ef51c5cb07308d60ecdeb58cd20e86183e566f1612df8539"
    },
    {
      "family": "Onboarding",
      "path": "server/lib/courseVisibilityEntitlement.ts",
      "expectedSha256": "05ba5a713d2e2defb82184d46305d4a2741f60c8693e87f578e815a63856e464",
      "recordApprovedSha256": "a8a5908453e9e9cf74b0cea419253ad234a28fbcaa689b2a3f5a27ffbdb86115"
    },
    {
      "family": "Onboarding",
      "path": "shared/subscriptionEntitlement.ts",
      "expectedSha256": "4034b56da9bb1165976c48f6aec9f0ae9c966e45bf4673be4c37d55451cacc67",
      "recordApprovedSha256": "d053463aa6489e04b989ef801c24262de747e6831fedce16ad724ba413d80788"
    },
    {
      "family": "Owner",
      "path": "client/src/components/OrgSwitcher.tsx",
      "expectedSha256": "a77f38129cd9023d76822573fd686f7c6d26cbcc619feb6685eade62d9d39d23",
      "recordApprovedSha256": "2ab5ca29832cbbe1c1f1043b1d11d68f63539e7394a4be093cf0c416e4c12735"
    },
    {
      "family": "Owner",
      "path": "client/src/components/DashboardLayout.tsx",
      "expectedSha256": "400c76fef40748fd7ea4c3f0e17132523768b3124100d27493408d5639ee3650",
      "recordApprovedSha256": "7f0dafcad5b50a0104ddbd443708cf6413789efe72614a3de21e060b22c6b9e1"
    },
    {
      "family": "Owner",
      "path": "client/src/hooks/useOrgScope.ts",
      "expectedSha256": "9f3a766bd8ea98870f3dd53bdafe9b191234fa7ce01f7503f2548c7675b3cd73",
      "recordApprovedSha256": "983250e7b6d83ea5ccb3d6b2b4f57fbd376b296c59d7a10fed5b60676e14c662"
    },
    {
      "family": "Owner",
      "path": "client/src/pages/lms/LmsDashboardPage.tsx",
      "expectedSha256": "71107cb762dc3961dde24c626a1703edbbaf95c7bd5a84c408dfe4a3a44db7b0",
      "recordApprovedSha256": "e0062fee5dc28eb84a34db1eed32355b30e77197cca189abb4bc02dbe4e7bc57"
    },
    {
      "family": "Owner",
      "path": "client/src/pages/auth/LoginPage.tsx",
      "expectedSha256": "53ce01686ec0211f1d009cf05f0e6022fd1b8c1c09464e6726734de3e69c3138",
      "recordApprovedSha256": "bdb19887a324a2f0f8f83a4a8588eb77b9d21f6d69d0a9f28b0fa0f21bf1b21a"
    },
    {
      "family": "Owner",
      "path": "client/src/lib/course360AppLoginReturn.ts",
      "expectedSha256": "7e6ca18abfda6873ad6dd5b5ff6092483711833010460df2bc6e9216f42724dd",
      "recordApprovedSha256": "d904846c779c1e1470f0a2966fe70c1c6bb48b0839576a93a90c2d4eff539bf2"
    },
    {
      "family": "PaidTools",
      "path": "server/lib/emailWorkflowEngine.ts",
      "expectedSha256": "1486b2d41742decd0d087261e569d7404579226ce28181fa1b81eb7c4fb6ac76",
      "recordApprovedSha256": "a4858204bc5a63fa7ff7cb6a90b9e078ee656a621173960859f704494a8499e0"
    },
    {
      "family": "PaidTools",
      "path": "server/routers/emailWorkflowRouter.ts",
      "expectedSha256": "3d075d843baa40faa09147a63f15d38dddf60073c8649ca300ae836e51c092bb",
      "recordApprovedSha256": "132c4816173f0febf998a1edf83826de53f1c8cfda6550dc92223d8e5a2281d0"
    },
    {
      "family": "PaidTools",
      "path": "server/routers/emailCampaignRouter.ts",
      "expectedSha256": "fa7a3c05a24781284e3538840beefa8aaa15fd990a16b615f83335c69961aa80",
      "recordApprovedSha256": "321ba5b260f6eaf7c4e4e39a087f56a1683799e74853e32aa5f30fd2ff3ecfad"
    },
    {
      "family": "PaidTools",
      "path": "server/emailCampaignsRouter.ts",
      "expectedSha256": "1699ab14bd358dfd3dbcb7a6049418bb06722594f413321fce7b7f44b7093714",
      "recordApprovedSha256": "eefb7b1223a868f60a701279975a5abd332abf50bafe85db42ccd98725e904ea"
    },
    {
      "family": "PaidTools",
      "path": "client/src/quiz-creator/store/quizStore.ts",
      "expectedSha256": "6e59978308bc93d99b26d97973b9298b54f2a2ae43a2d7b682001fbc6215d7d3",
      "recordApprovedSha256": "5f0a60d4b48a9fa9ae260a70223b280bdbd68895181b2eb03e2f5971d2283850"
    },
    {
      "family": "PaidTools",
      "path": "client/src/quiz-creator/components/LicenseManager.tsx",
      "expectedSha256": "6b8fd2a6e18f99f7d8ecca2751a3dd106127e3f18c88ce716d2f6e34dc362c0c",
      "recordApprovedSha256": "bee1516dee817db877090462ac0bf5962f2048f078e7cb9e75470d3d8780edc8"
    },
    {
      "family": "PaidTools",
      "path": "client/src/quiz-creator/components/EditorToolbar.tsx",
      "expectedSha256": "11f0c4cfcb612ab9c58cd815332f63be9c210bd78d93caa12caa786a522668a4",
      "recordApprovedSha256": "57873eb97b9b35d2e1b72e5d66d9f2252ccfe59c7e7cb234ea2318f480b30c5b"
    },
    {
      "family": "PaidTools",
      "path": "client/src/pages/StudioLandingPage.tsx",
      "expectedSha256": "f01c494420445254b36be672dfb140e6e5d3c632d70fc1a7a5bc1ba24bfc8476",
      "recordApprovedSha256": "01361f9a4dfbcc58454ca08bc4da58702055bec71bc8f99daaa6e22878cb0ccb"
    },
    {
      "family": "PaidTools",
      "path": "client/src/pages/CreatorLandingPage.tsx",
      "expectedSha256": "483bf964c346f665020fb6999a658a06ba9ced0920452873694a78f610712fd5",
      "recordApprovedSha256": "21a0761a02554a4961ce91e037412e2aff9e56cecbf5b5ab8176ce31a5952b0d"
    },
    {
      "family": "PaidTools",
      "path": "client/src/pages/QuizCreatorLandingPage.tsx",
      "expectedSha256": "1b84554c6eb70d69b10472fbe73a4219bb661d2dd38ccd32ece903360eb0291a",
      "recordApprovedSha256": "b32973f3698e2104674f02d49d5c13b540be068a2a0fb8eecb520e3793fcfddc"
    },
    {
      "family": "Lms",
      "path": "server/lmsRouter.ts",
      "expectedSha256": "5a9e45e1d6c84b82b96767ee723594b1b431e03ed0c27bcb774c89f5a9d49c26",
      "recordApprovedSha256": "7056cc1477128d3ad6d95c36bf114eb53df23684180e08a46a07a73058e4ff3f"
    },
    {
      "family": "Lms",
      "path": "server/lmsDb.ts",
      "expectedSha256": "33dd3d2de032d0ce2f3edf08f3c95c9509a9c68888ca454734230b51a388167c",
      "recordApprovedSha256": "458226392f52c07b9736b389e8b9233fa4454ef2582553f59d941eb5661886d9"
    },
    {
      "family": "Lms",
      "path": "server/routers/lmsRouter.ts",
      "expectedSha256": "7a3215bcc53e8970c0f0abf54adf23e85eb178c78b35deaf68b462b41fc2366a",
      "recordApprovedSha256": "d1a3778f02318f007c8d3857f9bca0f7e0e70ffc0ded8bc6b36bf5413e55980b"
    },
    {
      "family": "Lms",
      "path": "server/routers/lmsHelpers.ts",
      "expectedSha256": "7463c99d4d2a832fe6112736d43ac7ed508b03e60028591a828a19c59f6349ed",
      "recordApprovedSha256": "93dda4b8db6a01b2d38fe0a9ce903d23e1218093ce6cb3495cb77e5313c0902e"
    },
    {
      "family": "Lms",
      "path": "server/routers/lmsCourseBuilderRouter.ts",
      "expectedSha256": "733e8987a4928d1128c6acaa914c918a00548ac1d39ba1f99ef5ac91981f6dd9",
      "recordApprovedSha256": "b25b6235413b481a16b75b45f0c240e7d634e3abe27c3b3996a7d1a84a82a4f3"
    },
    {
      "family": "Lms",
      "path": "server/routers/lmsEnrollmentAdminRouter.ts",
      "expectedSha256": "1784eeeed60e0e072667e1ec5075d232586134d1af560906a983e74312de5c54",
      "recordApprovedSha256": "088d934adafba28248e77db7ebb7cf3c0ac1a321dda5be35f32b9e34e44068ce"
    },
    {
      "family": "Lms",
      "path": "server/routers/lmsAdminRouter.ts",
      "expectedSha256": "9978e71170f2bc670c1193b0011166181f438958d86ecb424195f03f91d6a7b1",
      "recordApprovedSha256": "85787d6c51a91c1e58b64a96ad6dfb133a22f20407c26011c050176583c198c8"
    },
    {
      "family": "Lms",
      "path": "server/routers/lmsQuizLandingRouter.ts",
      "expectedSha256": "1e27e6fa9aaef6a0b86168cbe3b0f77e3037115c209299c97cfbcd4c7b5b0bfd",
      "recordApprovedSha256": "6c81943cd16fef9383c1937588509fe7318b38368df9622595d4a4f0a4727287"
    },
    {
      "family": "Lms",
      "path": "server/lib/enrollmentAccess.ts",
      "expectedSha256": "6f1b33028f74f9a361869eff925cfc36d6723ac7b3fb616da9561d3d153ced2b",
      "recordApprovedSha256": "e690a1b9a6499dad5c18af7e54f2eb572b8693bc31eab9f0133bb81b43c1014d"
    },
    {
      "family": "Lms",
      "path": "client/src/pages/lms/SchoolMyCoursesPage.tsx",
      "expectedSha256": "2d16329ae56d9c64ccd736065b33cf08fca7e5bd851400769544a181be2f6090",
      "recordApprovedSha256": "59f56bcf1491eae73fd99a4d40212f34f6d00bd01a0a83499062a920e3bb7bc0"
    },
    {
      "family": "Lms",
      "path": "client/src/pages/lms/CoursePlayer.tsx",
      "expectedSha256": "23e8b4092900fe23c433f089c8eea4c6497ea364760815187b51f3479696c084",
      "recordApprovedSha256": "be317714fccf12f49a7f777e538dece15544c03f8cd3d736a94ea4e66ed8109c"
    },
    {
      "family": "Lms",
      "path": "client/src/pages/lms/CoursePlayerPage.tsx",
      "expectedSha256": "4438b37db91b3800aa632ce70868defa01a78a3ca77514ab2d8ca6642658f871",
      "recordApprovedSha256": "ee73c558432374ca389fae7d59d619b3f24fa4764613c87e2ff98dd6fe893f11"
    },
    {
      "family": "Readiness",
      "path": "server/_core/index.ts",
      "expectedSha256": "d7b54f588405adebed6cf214f01ec2528fc1abe37fca7f821a0ce58eeaeee3bf",
      "recordApprovedSha256": "7e1ecc268e5991983c3fc4cfdb85272dfe1ed17b3e77616d7bf6f065b219a16a"
    },
    {
      "family": "Readiness",
      "path": "server/lib/course360PaymentBootstrap.ts",
      "expectedSha256": "37f26ba2dc56053e3ba44bfef8face69c36bd7868bc819cbb2b82e0585fd0987",
      "recordApprovedSha256": "8dac40e73b5dce9b66cdbd39ea14261a9c7059575cc0d9fb3cf8a037fbe09574"
    },
    {
      "family": "SchoolCommerce",
      "path": "server/_core/index.ts",
      "expectedSha256": "1d4056fd77aaf9b8974141e75e7d924bbafcf5ab10356f1c0fba4a8de5d15237",
      "recordApprovedSha256": "d7b54f588405adebed6cf214f01ec2528fc1abe37fca7f821a0ce58eeaeee3bf"
    },
    {
      "family": "SchoolCommerce",
      "path": "server/course360SchoolStripeWebhook.ts",
      "expectedSha256": "da490a4216f724098a82ac8e93934cbd9b429ea5bca1e25a01a4fdce35e380f2",
      "recordApprovedSha256": "ba7535aa6ccbc20d5ac407c3888b94aca9aa2404d0c61a46940f3174b42eee47"
    },
    {
      "family": "SchoolCommerce",
      "path": "server/lib/course360SchoolStripeGateway.ts",
      "expectedSha256": "66ebcba35e4c8546c5f35b083e25b461bd2ce9bb93bc04ed7b928f60d93383a5",
      "recordApprovedSha256": "ba34fb318734e8a2db8a407472094960267a8bf340e0cb29d22a74f8b46dfd9e"
    },
    {
      "family": "SchoolCommerce",
      "path": "server/lib/course360HostedCheckout.ts",
      "expectedSha256": "dacc86da308453bee71d3ebe44d939a1747de57495d067d6f2195fca7aa020de",
      "recordApprovedSha256": "6c7f6130a0f8dbaee12ce824a56264205b491b1703c0966e0deba04705a650b2"
    },
    {
      "family": "SchoolCommerce",
      "path": "server/lib/course360HostedCheckoutReconciliation.ts",
      "expectedSha256": "c220b55eb2508ace825ee62de6502896c5d3a848f67500e1d0e627be584f8e5c",
      "recordApprovedSha256": "81c24b6c914d7ebc5fe68a3b2907ef9be31071e044cbd4eeb2766c983e7cd1b4"
    },
    {
      "family": "SchoolCommerce",
      "path": "server/routers/lmsCheckoutRouter.ts",
      "expectedSha256": "5f800818849fca0d796578471e62ae0fe5c56a32b749f1d701b47832471bfed0",
      "recordApprovedSha256": "c875a16107841eedc9fa50edbb2a7186cedf9f466187f18ad1c6f67c279cc011"
    },
    {
      "family": "SchoolCommerce",
      "path": "server/routers/downloadsRouter.ts",
      "expectedSha256": "3d41d2bb53ae06f5e34000ea2e4f5ddb507e9c07ac72950a6815cf64dab90516",
      "recordApprovedSha256": "a5d0dcd0aecc6b64af3c9531a2cec2c3be4ba1f0445c89e65aa9abd3eb7f16ec"
    },
    {
      "family": "SchoolCommerce",
      "path": "server/teachificPayRouter.ts",
      "expectedSha256": "2da3d658f361dfc9df421c6f0ddf200c2948efe71feeafb16b9c94754f552a5b",
      "recordApprovedSha256": "f90749333880fefa6e0ba44fa3c98c3044e7013ae26e8024f5e814734842269f"
    },
    {
      "family": "SchoolCommerce",
      "path": "server/digitalDownloadRoutes.ts",
      "expectedSha256": "c503bb84ba931e55ecd1cb4a84e4808498b8797b395e034bff74f9648a418268",
      "recordApprovedSha256": "c56c77a1fd32480c4bd89cfe89063682052b7bf5aeb41dafb76d50c5af264cd6"
    },
    {
      "family": "SchoolCommerce",
      "path": "server/contentRoutes.ts",
      "expectedSha256": "cd61f57c1968361e18dbab9bfe56c111495db4cd87dec367878dff894efd5a49",
      "recordApprovedSha256": "ee09f0a3cd1e70e2ed1fbeafdc39ba30a5df147ca0131e15f2bd8fc0988fba3e"
    },
    {
      "family": "SchoolCommerce",
      "path": "client/src/pages/lms/CourseLanding.tsx",
      "expectedSha256": "1963eeaa788c2f526f3d189615ba04a2107b6c0a1158a51a5ad75a8aee2089c0",
      "recordApprovedSha256": "6a3449f75a84f322a9b5018e629f1740f5c35f17d6ae391d8e2ed87e0b29bc54"
    },
    {
      "family": "MobileSync",
      "path": "client/src/pages/admin/FunnelPageEditor.tsx",
      "expectedSha256": "11f3c747cfa17df3aa12128b215489603d80a9d5706a163684d4c5b0367438a8",
      "recordApprovedSha256": "63e9005cdcae84b9ebbe8dbfaaec1eb20c7dfb52ef82c3c3e85de27454c9a5f1"
    },
    {
      "family": "MobileSync",
      "path": "client/src/pages/admin/SitePageBuilder.tsx",
      "expectedSha256": "4174ce699682ffb83969ac5392c4e542818e1c02a53aeebdcd4b6c672ed06cea",
      "recordApprovedSha256": "34c83f3838dfbfda560e5ef477f1c9efb42779861ece57894960d4690b7543bc"
    },
    {
      "family": "MobileSync",
      "path": "client/src/pages/admin/LandingPageBuilder.tsx",
      "expectedSha256": "3f5e77c0e49d263bc943be3cd844e0511141debebd2e5e969020273c0619d295",
      "recordApprovedSha256": "ab1bab223d837ef7986ddebe320835b918c9fdba515da6e09c6b0f606b6cd092"
    },
    {
      "family": "MobileSync",
      "path": "client/src/pages/lms/LandingPageBuilder.tsx",
      "expectedSha256": "059d77a951859ac626c83b3e3ae6ee0fb92ee118e06e0afce0e405d13033b5f0",
      "recordApprovedSha256": "8c80dbf2bea99dcadc7ff6519b91384b76b7adfe78e1b21de9aba061163ba639"
    },
    {
      "family": "MobileSync",
      "path": "client/src/pages/marketing/FunnelPageEditor.tsx",
      "expectedSha256": "05f23f7c823b04c342cac61a795d37131bca932be77fb72c686f0925d530af9b",
      "recordApprovedSha256": "f7e7672c16a83512d903744bc068f8e21faac60db022a024a67f25652781616c"
    },
    {
      "family": "MobileEditor",
      "path": "client/src/components/LessonBlockEditor.tsx",
      "expectedSha256": "d9583b666f6b740efd3572f9b4689692dc81a44b7ffc75f9a97d5353413e8bc1",
      "recordApprovedSha256": "ea406143090b09db8508de8d5d03ed96b734b246b805b3ed3d5c308d0786dac0"
    },
    {
      "family": "MobileEditor",
      "path": "client/src/pages/admin/LandingPageBuilder.tsx",
      "expectedSha256": "11dd04ad7a80dd3a83708e8b5a3e8dfb1eaceff1321f8bcd4ecf7c4ace25d449",
      "recordApprovedSha256": "3f5e77c0e49d263bc943be3cd844e0511141debebd2e5e969020273c0619d295"
    },
    {
      "family": "MobileEditor",
      "path": "client/src/pages/lms/CourseBuilderPage.tsx",
      "expectedSha256": "0942eb19413bc3c5ce16f37fce3303f7f108c960bd059119eda1fcb16c1c9308",
      "recordApprovedSha256": "e65076fcc7ecd10fc1032b6e70822f485122854ae74ce9780700870611b4c3fe"
    },
    {
      "family": "MobileEditor",
      "path": "client/src/pages/lms/LandingPageBuilder.tsx",
      "expectedSha256": "561f1e9751b2c0f83dc7a657d156e0b5d61b5750a3fcffd2f2ee6c8defc2ec32",
      "recordApprovedSha256": "059d77a951859ac626c83b3e3ae6ee0fb92ee118e06e0afce0e405d13033b5f0"
    }
  ],
  "historicalProvenance": [
    {
      "path": "client/src/pages/admin/LandingPageBuilder.tsx",
      "sha256": "11dd04ad7a80dd3a83708e8b5a3e8dfb1eaceff1321f8bcd4ecf7c4ace25d449",
      "pinnedBy": "server/fixtures/course360MobileEditorInverse.json",
      "pinExport": "files",
      "pinField": "baselineSha256"
    },
    {
      "path": "client/src/pages/admin/LandingPageBuilder.tsx",
      "sha256": "3f5e77c0e49d263bc943be3cd844e0511141debebd2e5e969020273c0619d295",
      "pinnedBy": "server/fixtures/course360MobileEditorInverse.json",
      "pinExport": "files",
      "pinField": "approvedSha256"
    },
    {
      "path": "client/src/pages/admin/LandingPageBuilder.tsx",
      "sha256": "3f5e77c0e49d263bc943be3cd844e0511141debebd2e5e969020273c0619d295",
      "pinnedBy": "server/fixtures/course360MobileSyncInverse.json",
      "pinExport": "files",
      "pinField": "baselineSha256"
    },
    {
      "path": "client/src/pages/lms/CourseLanding.tsx",
      "sha256": "1963eeaa788c2f526f3d189615ba04a2107b6c0a1158a51a5ad75a8aee2089c0",
      "pinnedBy": "server/course360LaunchContinuationPreservation.ts",
      "pinExport": "COURSE360_CONTINUATION_INVERSES",
      "pinField": "downstreamSha256"
    },
    {
      "path": "client/src/pages/lms/CourseLanding.tsx",
      "sha256": "1963eeaa788c2f526f3d189615ba04a2107b6c0a1158a51a5ad75a8aee2089c0",
      "pinnedBy": "server/course360LaunchRepairPreservation.ts",
      "pinExport": "COURSE360_LAUNCH_REPAIR_INVERSES",
      "pinField": "baselineSha256"
    },
    {
      "path": "client/src/pages/lms/CourseLanding.tsx",
      "sha256": "1963eeaa788c2f526f3d189615ba04a2107b6c0a1158a51a5ad75a8aee2089c0",
      "pinnedBy": "server/course360LaunchSchoolCommercePreservation.ts",
      "pinExport": "course360LaunchSchoolCommercePreservation",
      "pinField": "baselineSha256"
    },
    {
      "path": "client/src/pages/lms/CourseLanding.tsx",
      "sha256": "6a3449f75a84f322a9b5018e629f1740f5c35f17d6ae391d8e2ed87e0b29bc54",
      "pinnedBy": "server/course360LaunchContinuationPreservation.ts",
      "pinExport": "COURSE360_CONTINUATION_INVERSES",
      "pinField": "baselineSha256"
    },
    {
      "path": "client/src/pages/lms/CourseLanding.tsx",
      "sha256": "6a3449f75a84f322a9b5018e629f1740f5c35f17d6ae391d8e2ed87e0b29bc54",
      "pinnedBy": "server/course360LaunchContinuationPreservation.ts",
      "pinExport": "COURSE360_CONTINUATION_INVERSES",
      "pinField": "downstreamSha256"
    },
    {
      "path": "client/src/pages/lms/CourseLanding.tsx",
      "sha256": "6a3449f75a84f322a9b5018e629f1740f5c35f17d6ae391d8e2ed87e0b29bc54",
      "pinnedBy": "server/course360LaunchRepairPreservation.ts",
      "pinExport": "COURSE360_LAUNCH_REPAIR_INVERSES",
      "pinField": "approvedSha256"
    },
    {
      "path": "client/src/pages/lms/CourseLanding.tsx",
      "sha256": "6a3449f75a84f322a9b5018e629f1740f5c35f17d6ae391d8e2ed87e0b29bc54",
      "pinnedBy": "server/course360LaunchSchoolCommercePreservation.ts",
      "pinExport": "course360LaunchSchoolCommercePreservation",
      "pinField": "repairedSha256"
    },
    {
      "path": "client/src/pages/lms/CoursePlayer.tsx",
      "sha256": "23e8b4092900fe23c433f089c8eea4c6497ea364760815187b51f3479696c084",
      "pinnedBy": "server/course360LaunchLmsPreservation.ts",
      "pinExport": "COURSE360_LAUNCH_LMS_INVERSES",
      "pinField": "baselineSha256"
    },
    {
      "path": "client/src/pages/lms/CoursePlayer.tsx",
      "sha256": "23e8b4092900fe23c433f089c8eea4c6497ea364760815187b51f3479696c084",
      "pinnedBy": "server/course360LaunchRepairPreservation.ts",
      "pinExport": "COURSE360_LAUNCH_REPAIR_INVERSES",
      "pinField": "baselineSha256"
    },
    {
      "path": "client/src/pages/lms/LandingPageBuilder.tsx",
      "sha256": "059d77a951859ac626c83b3e3ae6ee0fb92ee118e06e0afce0e405d13033b5f0",
      "pinnedBy": "server/fixtures/course360MobileEditorInverse.json",
      "pinExport": "files",
      "pinField": "approvedSha256"
    },
    {
      "path": "client/src/pages/lms/LandingPageBuilder.tsx",
      "sha256": "059d77a951859ac626c83b3e3ae6ee0fb92ee118e06e0afce0e405d13033b5f0",
      "pinnedBy": "server/fixtures/course360MobileSyncInverse.json",
      "pinExport": "files",
      "pinField": "baselineSha256"
    },
    {
      "path": "client/src/pages/lms/LandingPageBuilder.tsx",
      "sha256": "561f1e9751b2c0f83dc7a657d156e0b5d61b5750a3fcffd2f2ee6c8defc2ec32",
      "pinnedBy": "server/fixtures/course360MobileEditorInverse.json",
      "pinExport": "files",
      "pinField": "baselineSha256"
    },
    {
      "path": "server/course360LandingRendering.test.ts",
      "sha256": "30a6d36b7059c9cabd8b5d657a1e76ecf56caff3dbc6edcf315a6e88c09d4718",
      "pinnedBy": "server/course360LaunchContinuationPreservation.ts",
      "pinExport": "COURSE360_CONTINUATION_INVERSES",
      "pinField": "downstreamSha256"
    },
    {
      "path": "server/course360LandingRendering.test.ts",
      "sha256": "30a6d36b7059c9cabd8b5d657a1e76ecf56caff3dbc6edcf315a6e88c09d4718",
      "pinnedBy": "server/course360LaunchRepairIntegrationPreservation.ts",
      "pinExport": "COURSE360_LAUNCH_REPAIR_INTEGRATION_INVERSES",
      "pinField": "baselineSha256"
    },
    {
      "path": "server/course360LandingRendering.test.ts",
      "sha256": "30a6d36b7059c9cabd8b5d657a1e76ecf56caff3dbc6edcf315a6e88c09d4718",
      "pinnedBy": "server/course360LaunchRepairPreservation.ts",
      "pinExport": "COURSE360_LAUNCH_REPAIR_INVERSES",
      "pinField": "baselineSha256"
    },
    {
      "path": "server/course360LandingRendering.test.ts",
      "sha256": "9139ec794891432d5f9039416d8f7fefce6d6e65dec0742d3addcb4d0b805833",
      "pinnedBy": "server/course360LaunchContinuationPreservation.ts",
      "pinExport": "COURSE360_CONTINUATION_INVERSES",
      "pinField": "baselineSha256"
    },
    {
      "path": "server/course360LandingRendering.test.ts",
      "sha256": "9139ec794891432d5f9039416d8f7fefce6d6e65dec0742d3addcb4d0b805833",
      "pinnedBy": "server/course360LaunchContinuationPreservation.ts",
      "pinExport": "COURSE360_CONTINUATION_INVERSES",
      "pinField": "downstreamSha256"
    },
    {
      "path": "server/course360LandingRendering.test.ts",
      "sha256": "9139ec794891432d5f9039416d8f7fefce6d6e65dec0742d3addcb4d0b805833",
      "pinnedBy": "server/course360LaunchRepairIntegrationPreservation.ts",
      "pinExport": "COURSE360_LAUNCH_REPAIR_INTEGRATION_INVERSES",
      "pinField": "approvedSha256"
    },
    {
      "path": "server/course360LandingRendering.test.ts",
      "sha256": "9139ec794891432d5f9039416d8f7fefce6d6e65dec0742d3addcb4d0b805833",
      "pinnedBy": "server/course360LaunchRepairPreservation.ts",
      "pinExport": "COURSE360_LAUNCH_REPAIR_INVERSES",
      "pinField": "approvedSha256"
    },
    {
      "path": "server/course360LaunchSchoolCommerceLanding.test.tsx",
      "sha256": "3e0ef7363a00f36caebb21066fa642e454d1ecd27a6f643ad1da5830a2c287e5",
      "pinnedBy": "server/course360LaunchContinuationPreservation.ts",
      "pinExport": "COURSE360_CONTINUATION_INVERSES",
      "pinField": "baselineSha256"
    },
    {
      "path": "server/routers/lmsQuizLandingRouter.ts",
      "sha256": "1e27e6fa9aaef6a0b86168cbe3b0f77e3037115c209299c97cfbcd4c7b5b0bfd",
      "pinnedBy": "server/course360LaunchLmsPreservation.ts",
      "pinExport": "COURSE360_LAUNCH_LMS_INVERSES",
      "pinField": "baselineSha256"
    },
    {
      "path": "server/routers/lmsQuizLandingRouter.ts",
      "sha256": "1e27e6fa9aaef6a0b86168cbe3b0f77e3037115c209299c97cfbcd4c7b5b0bfd",
      "pinnedBy": "server/course360LaunchRepairPreservation.ts",
      "pinExport": "COURSE360_LAUNCH_REPAIR_INVERSES",
      "pinField": "baselineSha256"
    }
  ],
  "recordSources": [
    "server/course360LaunchContinuationPreservation.ts",
    "server/course360LaunchContinuationReviewFixPreservation.ts",
    "server/course360LaunchCorrectiveCommercePreservation.ts",
    "server/course360LaunchForms360Preservation.ts",
    "server/course360LaunchLmsPreservation.ts",
    "server/course360LaunchOnboardingPreservation.ts",
    "server/course360LaunchOwnerPreservation.ts",
    "server/course360LaunchPaidToolsPreservation.ts",
    "server/course360LaunchReadinessPreservation.ts",
    "server/course360LaunchRepairIntegrationPreservation.ts",
    "server/course360LaunchRepairPreservation.ts",
    "server/course360LaunchSchoolCommercePreservation.ts",
    "server/course360LaunchWebinarPreservation.ts",
    "server/fixtures/course360MobileEditorInverse.json",
    "server/fixtures/course360MobileSyncInverse.json"
  ],
  "expectedNewFeaturePaths": [
    "client/src/components/Course360BlockVisibility.tsx",
    "client/src/components/Course360BlockVisibilityIntegration.tsx",
    "client/src/components/Course360LandingBlockAi.tsx",
    "client/src/components/Course360LandingReviewSamples.tsx",
    "client/src/components/Course360PublishedVisibilityAdapters.tsx",
    "server/course360LaunchBlockVisibility.test.tsx",
    "server/course360LaunchEmailVisibilityExclusion.test.tsx",
    "server/course360LaunchLandingBlockAi.test.ts",
    "server/course360LaunchLandingBlockAiUi.test.tsx",
    "server/course360LaunchLandingReviewSampleRendering.test.tsx",
    "server/course360LaunchLandingReviewSampleUi.test.tsx",
    "server/course360LaunchLandingReviewSamples.test.ts",
    "server/course360LaunchLearnerVisibility.test.tsx",
    "server/course360LaunchPublishedVisibility.test.tsx",
    "server/lib/course360LandingBlockAi.ts",
    "server/routers/course360LandingBlockAiRouter.ts",
    "shared/course360BlockVisibility.ts",
    "shared/course360LandingBlockAi.ts",
    "shared/course360LandingReviewSamples.ts"
  ],
  "archiveInputHashes": {
    "f85Inventory": "9277351ff90908e568e633e3786410df3f57f328c4553e639ecd53292e0af686",
    "ddcArchive": "969de021f8c290b4993eda87674a73cd5ca7c8f1537a61adfa0efffe93d4672d"
  }
};
const inventory: Readonly<Record<string, string>> = evidence.inventory;
const read = (path: string) => readFileSync(path, "utf8");
const hash = (source: string | Buffer) => createHash("sha256").update(source).digest("hex");
const lfLines = (source: string) => source.match(/[^\n]*\n|[^\n]+$/g) ?? [];
const originalCache = new Map<string, string>();
function original(path: string) {
  if (!originalCache.has(path)) {
    const restored = restore(path, read(path));
    expect(hash(restored), path + " exact f85 digest").toBe(inventory[path]);
    originalCache.set(path, restored);
  }
  return originalCache.get(path)!;
}
function metadata(path: string, source: string) {
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  expect((ast as any).parseDiagnostics, path).toHaveLength(0);
  const arrays: { name: string; literalSha256: string }[] = [];
  const cases: { callee: string; args: string[] }[] = [];
  const matchers: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && node.initializer) {
      let literal = node.initializer;
      while (ts.isAsExpression(literal) || ts.isSatisfiesExpression(literal) || ts.isParenthesizedExpression(literal)) literal = literal.expression;
      if (ts.isArrayLiteralExpression(literal)) arrays.push({ name: node.name.getText(ast), literalSha256: hash(literal.getText(ast)) });
    }
    if (ts.isCallExpression(node) && node.expression.getText(ast) === "expect") {
      let outer: ts.Node = node;
      while (outer.parent && ((ts.isPropertyAccessExpression(outer.parent) && outer.parent.expression === outer) || (ts.isCallExpression(outer.parent) && outer.parent.expression === outer))) outer = outer.parent;
      matchers.push(outer.getText(ast).slice(node.getText(ast).length));
    }
    if (ts.isCallExpression(node) && /^(?:it|test|describe)(?:\.|\[|$)/.test(node.expression.getText(ast))) {
      cases.push({ callee: node.expression.getText(ast), args: [...node.arguments].filter(a => !ts.isArrowFunction(a) && !ts.isFunctionExpression(a)).map(a => a.getText(ast)) });
    }
    ts.forEachChild(node, visit);
  };
  visit(ast); return { arrays, cases, matchers };
}
function assertFrozen(value: unknown) {
  if (value !== null && typeof value === "object") {
    expect(Object.isFrozen(value)).toBe(true);
    for (const child of Object.values(value)) assertFrozen(child);
  }
}
function rejectTampered(path: string, source: string) {
  const wrong = inverses.find(row => row.path !== path)!;
  expect(() => restore(wrong.path, source), path + " wrong owned path").toThrow();
  for (const invalid of [source + "\n", source.slice(1), source + source, "/*unreviewed*/" + source, source.slice(0, -1)]) {
    expect(() => restore(path, invalid), path + " tamper").toThrow();
  }
}

// Interpret old literal records from f85 bytes, never mutable helper exports.
// Each graph edge checks both complete hashes AND each exact inverse fragment.
type OldRecord = Record<string, any> & { _pinnedBy: string; _export: string; _indexUnit: string };
function archivedRecords(): OldRecord[] {
  const rows: OldRecord[] = [];
  for (const path of evidence.recordSources) {
    const source = original(path);
    if (path.endsWith(".json")) {
      for (const row of JSON.parse(source).files) rows.push({ ...row, _pinnedBy: path, _export: "files", _indexUnit: "pairs" });
      continue;
    }
    const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    for (const node of ast.statements) {
      if (!ts.isVariableStatement(node) || !node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
      for (const declaration of node.declarationList.declarations) {
        if (!declaration.initializer) continue;
        let literal = declaration.initializer;
        while (ts.isAsExpression(literal) || ts.isSatisfiesExpression(literal) || ts.isParenthesizedExpression(literal)) literal = literal.expression;
        if (!ts.isArrayLiteralExpression(literal)) continue;
        for (const element of literal.elements) {
          // Historical declarations are literal JSON object arrays. No evaluation.
          // The authoritative interpreter stops at the first nonliteral spread;
          // do not dynamically evaluate composed downstream exports.
          if (!ts.isObjectLiteralExpression(element)) break;
          const row = JSON.parse(element.getText(ast));
          rows.push({ ...row, _pinnedBy: path, _export: declaration.name.getText(ast), _indexUnit: source.includes("restored.slice(edit.start, edit.end)") ? "utf16" : "lines" });
        }
      }
    }
  }
  return rows;
}
function invertRecord(row: OldRecord, source: string) {
  expect(hash(source), row.path).toBe(row.approvedSha256 ?? row.repairedSha256);
  let restored = source;
  if (row.pairs || (row.edits?.length && !("start" in row.edits[0]))) {
    for (const pair of row.pairs ?? row.edits) {
      expect(restored.split(pair.after).length - 1, row.path + " unique fragment").toBe(1);
      restored = restored.replace(pair.after, pair.before);
    }
  } else if (row.edits) {
    if (row._indexUnit === "utf16") {
      for (const edit of [...row.edits].reverse()) {
        expect(restored.slice(edit.start, edit.end), row.path).toBe(edit.after);
        restored = restored.slice(0, edit.start) + edit.before + restored.slice(edit.end);
      }
    } else {
      const lines = lfLines(restored);
      for (const edit of [...row.edits].reverse()) {
        expect(lines.slice(edit.start, edit.end).join(""), row.path).toBe(edit.after);
        lines.splice(edit.start, edit.end - edit.start, ...lfLines(edit.before));
      }
      restored = lines.join("");
    }
  } else if ("before" in row && "after" in row) {
    expect(source, row.path).toBe(row.after); restored = row.before;
  } else throw new Error("Unsupported archived inverse schema " + row.path);
  expect(hash(restored), row.path + " graph edge baseline").toBe(row.baselineSha256 ?? row.beforeSha256);
  return restored;
}
let oldRecordsCache: OldRecord[] | undefined;
const graphCache = new Map<string, Map<string, string>>();
function graph(path: string) {
  if (graphCache.has(path)) return graphCache.get(path)!;
  const records = oldRecordsCache ??= archivedRecords();
  const first = original(path), reached = new Map([[hash(first), first]]), pending = [first];
  while (pending.length) {
    const source = pending.pop()!;
    for (const row of records.filter(row => row.path === path)) {
      if (!(row.edits || row.pairs || "before" in row) || hash(source) !== (row.approvedSha256 ?? row.repairedSha256)) continue;
      const restored = invertRecord(row, source), digest = hash(restored);
      if (!reached.has(digest)) { reached.set(digest, restored); pending.push(restored); }
    }
  }
  graphCache.set(path, reached); return reached;
}
const families: Record<string, (path: string, source: string) => string> = {
  Forms360: restoreCourse360Forms360Source, Webinar: restoreCourse360WebinarSource,
  ReviewFix: restoreCourse360LaunchReviewFixSource, Continuation: restoreCourse360LaunchContinuationSource,
  RepairIntegration: restoreCourse360LaunchRepairIntegrationSource, Repair: restoreCourse360LaunchRepairSource,
  CorrectiveCommerce: restoreCourse360LaunchCorrectiveCommerceSource, Onboarding: restoreCourse360LaunchOnboardingSource,
  Owner: restoreCourse360LaunchOwnerSource, PaidTools: restoreCourse360LaunchPaidToolsSource,
  Lms: restoreCourse360LaunchLmsSource, Readiness: restoreCourse360LaunchReadinessSource,
  SchoolCommerce: restoreCourse360LaunchSchoolCommerceSource,
  MobileSync: restoreCourse360MobileSyncSource, MobileEditor: restoreCourse360MobileEditorSource,
};

describe("exact additive newest Course360 block-tools preservation", () => {
  it("reconstructs every 1726 archived original path and all 403 old test files, with 394 raw and nine exact inverse tests", () => {
    expect(Object.keys(inventory)).toHaveLength(1726);
    expect(evidence.oldTestPaths).toHaveLength(403);
    expect(inverses).toHaveLength(30);
    expect(evidence.maintenancePaths).toHaveLength(11);
    for (const [path, digest] of Object.entries(inventory)) {
      if (inverses.some(row => row.path === path)) {
        const restored = original(path);
        expect(hash(restored), path).toBe(digest);
        expect(restore(path, restored), path + " idempotent").toBe(restored);
      } else {
        const current = readFileSync(path);
        expect(hash(current), path + " raw binary-safe digest").toBe(digest);
        expect(restore(path, current.toString("utf8"))).toBe(current.toString("utf8"));
      }
    }
    let raw = 0, reconstructed = 0;
    for (const path of evidence.oldTestPaths) {
      if (hash(read(path)) === inventory[path]) raw++; else reconstructed++;
      expect(hash(restore(path, read(path))), path).toBe(inventory[path]);
    }
    expect(raw).toBe(394); expect(reconstructed).toBe(9);
  });
  it("retains every original array literal, original case/skip/only/todo identity and complete matcher/expected chain", () => {
    for (const [path, expected] of Object.entries(evidence.guardMetadata)) {
      expect(metadata(path, original(path)), path + " archive guard").toEqual(expected);
      expect(metadata(path, read(path)), path + " raw-current guard").toEqual(expected);
    }
    const continuationPath = "server/course360LaunchContinuationPreservation.ts";
    expect(read(continuationPath)).toBe(original(continuationPath));
    const continuationArray = metadata(continuationPath, original(continuationPath)).arrays.find(row => row.name === "COURSE360_CONTINUATION_INVERSES")!;
    expect(metadata(continuationPath, read(continuationPath)).arrays).toContainEqual(continuationArray);
    const records = oldRecordsCache ??= archivedRecords();
    expect(records.filter(row => row._export === "COURSE360_CONTINUATION_INVERSES")).toHaveLength(45);
    expect(records.filter(row => row._export === "COURSE360_FORMS360_NAV_INVERSES")).toHaveLength(3);
    for (const path of evidence.helperPaths) expect(inverses.find(row => row.path === path)!.edits.every(edit => edit.before === "")).toBe(true);
  });
  it("keeps every exported literal record recursively frozen, independent, flat and free of self-pins", () => {
    for (const collection of [inverses, pins, historical]) assertFrozen(collection);
    const owned = [...inverses, ...pins].map(row => row.path);
    expect(new Set(owned).size).toBe(owned.length);
    for (const path of ["server/course360LaunchBlockToolsPreservation.ts", "server/course360LaunchBlockToolsPreservation.test.ts"]) expect(owned).not.toContain(path);
    const source = read("server/course360LaunchBlockToolsPreservation.ts");
    const ast = ts.createSourceFile("leaf.ts", source, ts.ScriptTarget.Latest, true);
    const imports = ast.statements.filter(ts.isImportDeclaration).map(node => (node.moduleSpecifier as ts.StringLiteral).text);
    expect(imports).toEqual(["node:crypto"]);
    const executableCalls: string[] = [];
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node)) executableCalls.push(node.expression.getText(ast));
      ts.forEachChild(node, visit);
    };
    visit(ast);
    expect(executableCalls).not.toContain("require");
    expect(executableCalls).not.toContain("import");
    expect(executableCalls).not.toContain("readFileSync");
  });
  it.each(inverses)("$path reconstructs exact complete current and f85 bytes, rejects wrong-path and every partial fragment", row => {
    const current = read(row.path), baseline = original(row.path);
    expect(hash(current)).toBe(row.approvedSha256);
    expect(hash(baseline)).toBe(row.baselineSha256);
    expect(restore(row.path, current)).toBe(baseline);
    expect(restore(row.path, baseline)).toBe(baseline);
    rejectTampered(row.path, current); rejectTampered(row.path, baseline);
    for (const edit of row.edits) {
      const lines = lfLines(current);
      expect(lines.slice(edit.start, edit.end).join("")).toBe(edit.after);
      const mutate = (value: string) => { const copy = [...lines]; copy.splice(edit.start, edit.end - edit.start, ...lfLines(value)); return copy.join(""); };
      const invalid = [mutate(""), mutate(edit.after + edit.after), mutate(edit.after + "/*edited*/"), current + edit.after];
      const partial = mutate(edit.before);
      if (partial !== baseline && partial !== current) invalid.push(partial);
      for (const value of invalid) if (value !== baseline && value !== current) expect(() => restore(row.path, value), row.path + " invalid inverse fragment").toThrow();
    }
  });
  it("pins every original fourteen feature sources and every authorized new review source/test, without gaps", () => {
    expect(pins.map(row => row.path).sort()).toEqual([...evidence.expectedNewFeaturePaths].sort());
    for (const row of pins) {
      expect(inventory[row.path]).toBeUndefined();
      const source = read(row.path);
      expect(hash(source), row.path).toBe(row.approvedSha256);
      expect(restore(row.path, source)).toBe(source);
      rejectTampered(row.path, source);
    }
  });
  it("proves every accepted historical state by same-path untouched-archive inverse graph and original pin field", () => {
    expect(historical).toEqual(evidence.historicalProvenance);
    const records = oldRecordsCache ??= archivedRecords();
    for (const row of historical) {
      const witness = records.find(record => record.path === row.path && record._pinnedBy === row.pinnedBy && record._export === row.pinExport && (row.pinField === "downstreamSha256" ? record.downstreamSha256?.includes(row.sha256) : record[row.pinField] === row.sha256));
      expect(witness, JSON.stringify(row)).toBeDefined();
      const source = graph(row.path).get(row.sha256);
      expect(source, "archive-proved " + row.path + ":" + row.sha256).toBeDefined();
      expect(hash(source!)).toBe(row.sha256);
      expect(restore(row.path, source!)).toBe(source);
      expect(restore(row.path, restore(row.path, source!))).toBe(source);
      rejectTampered(row.path, source!);
      const approvedDigests = new Set([inventory[row.path], ...historical.filter(pin => pin.path === row.path).map(pin => pin.sha256)]);
      for (const edge of records.filter(record => record.path === row.path && (record.approvedSha256 ?? record.repairedSha256) === row.sha256)) {
        for (const edit of edge.pairs ?? edge.edits ?? []) {
          if (!edit.after || !source!.includes(edit.after)) continue;
          for (const fragment of ["", edit.after + edit.after, edit.after + "/*unreviewed*/", edit.before]) {
            const invalid = source!.replace(edit.after, fragment);
            // A complete exact older state is already separately proved and
            // intentionally idempotent. Only unknown mixed/partial bytes reject.
            if (invalid !== source && !approvedDigests.has(hash(invalid))) expect(() => restore(row.path, invalid), row.path + " historical fragment").toThrow();
          }
        }
      }
    }
    // No approved historical state may be silently accepted without provenance.
    for (const row of inverses) {
      const accepted = new Set(historical.filter(pin => pin.path === row.path).map(pin => pin.sha256));
      for (const digest of graph(row.path).keys()) if (digest !== row.baselineSha256) expect(accepted.has(digest), row.path + ":" + digest).toBe(true);
    }
  });
  it("exercises every reachable unchanged old helper family directly from full current sources, not preprocessed inputs", () => {
    const counts: Record<string, number> = {};
    for (const row of evidence.familyRows) {
      const api = families[row.family];
      const current = read(row.path);
      // The original school-commerce contract explicitly removes readiness and
      // repair-integration first. Preserve that exact pre-existing chain; all
      // other families are entered directly from complete raw current bytes.
      const source = row.family === "SchoolCommerce" ? restoreCourse360LaunchReadinessSource(row.path, restoreCourse360LaunchRepairIntegrationSource(row.path, current)) : current;
      const result = api(row.path, source);
      expect(hash(result), row.family + ":" + row.path).toBe(row.expectedSha256);
      expect(graph(row.path).get(row.expectedSha256), "independent archive output").toBe(result);
      counts[row.family] = (counts[row.family] ?? 0) + 1;
    }
    for (const family of Object.keys(families)) expect(counts[family], family + " reachable contract witnesses").toBeGreaterThan(0);
    // Entry overlays normalize all leaf-owned paths even if an old family owns
    // no inverse for them; then the unchanged older layer does only its old work.
    for (const row of inverses) {
      const current = read(row.path), baseline = original(row.path);
      expect(restoreCourse360Forms360Source(row.path, current), row.path).toBe(restoreCourse360Forms360Source(row.path, baseline));
      expect(restoreCourse360MobileSyncSource(row.path, current), row.path).toBe(restoreCourse360MobileSyncSource(row.path, baseline));
      expect(() => restoreCourse360Forms360Source(row.path, current + "\n")).toThrow();
      expect(() => restoreCourse360MobileSyncSource(row.path, current + "\n")).toThrow();
    }
  });
  it("passes unowned exact paths and aliases unchanged, without generalizing its owned-path approvals", () => {
    const source = read(inverses[0].path);
    for (const path of ["./" + inverses[0].path, inverses[0].path + ".bak", "server/unowned-preservation-probe.ts", "client/src/App.tsx"]) expect(restore(path, source)).toBe(source);
    const unknown = "unreviewed entire source";
    for (const row of [...inverses, ...pins]) expect(() => restore(row.path, unknown)).toThrow();
  });
});
