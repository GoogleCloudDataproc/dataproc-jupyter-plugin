# Changelog
<!-- <START NEW CHANGELOG ENTRY> -->
## 0.2.1
* Build Cloud Console Links from the Host's Console Origin by @durczokj in #577
<!-- <END NEW CHANGELOG ENTRY> -->

<!-- <START NEW CHANGELOG ENTRY> -->
## 0.2.0
* Added flag to toggle Runtime Profile and legacy Runtime Template components by @srinivasan-acn in #508
* fix(runtime-profile): show Shared VPC host project in Network & security drawer on open by @aditee-accenture in #576
* KMS section dropdown loaders, empty states, and validation messages by @srinivasan-acn in #575
* fix(runtime-profile): add Service account placeholder and network/subnetwork loading states by @cdixit26 in #574
* Default execution identity to user account and fix session details display by @srinivasan-acn in #571
* fix(runtime-profile): display Default labels for unset session lifecycle times by @cdixit26 in #570
* Runtime Profile: Added 4.0 LTS (Spark 4.2, Java 25, Scala 2.13) runtime version option by @aditee-accenture in #566
* Runtime Profile(UI fix):Show Hive catalog name and CMEK key name in runtime profile creation summary by @aditee-accenture in #565
* fix(runtime-profile): API Not Enabled popup, Metastore API errors and sign-in fixes by @aditee-accenture in #535
* prevent Create button blink on load and improve Region validation UX by @srinivasan-acn in #543
* Sync display name with runtime profile name by @srinivasan-acn in #520
* Runtime-profile fix: rename create label and make form action bar sticky by @aditee-accenture in #513
* fix(runtime-profile): SSD size limits for large shapes and fixed L4 executor disk by @aditee-accenture in #510
* fix(runtime-profile): show saved disks in the edit-mode executor and driver drawer by @aditee-accenture in #511
* Subnetwork availability check and banner notification & IP range under subnetwork, and listing filter cleanup by @srinivasan-acn in #512
* Update listing table UI with Display name column and fix create flow & encryption labels by @srinivasan-acn in #507
* Fix - Runtime profile form defaults, drawer styling, and details view by @srinivasan-acn in #506
* Enabled Metastore Configuration and Network & security edit drawers in Runtime Profile details view by @srinivasan-acn in #498
* fix(runtime-profile): Metastore drawer QA fixes, BigLake catalog listing and project search by @aditee-accenture in #501
* Runtime-Profile: Edit flow (Part 3) - Metastore and End to end functionality by @aditee-accenture in #497
* fix(runtime-profile): update autoscaling display, network & security KMS UI, and dark theme drawer styling by @cdixit26 in #500
* fix(runtime-profile): create runtime profile UI fix by @aditee-accenture in #499
* Runtime Profile: Edit flow (Part 1) – open existing profile in the create form by @aditee-accenture in #490
* fix(runtime-profile): update runtime configuration drawer labels, version options, and dark theme styling by @cdixit26 in #494
* feat(runtime-profile): add network and security configuration edit drawer by @cdixit26 in #486
* Enabled Autoscaling, Session lifecycle, and Other customizations Section's edit drawers in details view by @srinivasan-acn in #493
* Runtime Profile : Edit metastore configuration 2 by @aditee-accenture in #485
* Fix - Runtime Profile list columns, details view defaults, and EditDrawer scroll isolation by @srinivasan-acn in #491
* feat(runtime-profile): add autoscaling, session lifecycle, and other customizations edit drawers by @cdixit26 in #483
* Enabled edit drawers to Runtime Profile Details (Runtime configuration & Executor and driver configuration) by @srinivasan-acn in #489
* Added Runtime Profile pricing estimate Section and Aligned Summary Section UI by @srinivasan-acn in #488
* Runtime Profile: Edit metastore configuration 1 by @aditee-accenture in #484
* Added Runtime Profile Summary section to Create Runtime Profile view by @srinivasan-acn in #482
* Configuration section for Runtime profile details by @srinivasan-acn in #481
* Runtime Profile : edit drawer for executor and driver configuration by @aditee-accenture in #480
* Add runtime profile details view with basic information by @srinivasan-acn in #478
* Runtime profile: edit runtime configuration by @cdixit26 in #479
* feat(runtime-profile): integrate create runtime profile API by @aditee-accenture in #477
* feat(runtime-profile): add RuntimeTemplate mapper function by @aditee-accenture in #467
<!-- <END NEW CHANGELOG ENTRY> -->

<!-- <START NEW CHANGELOG ENTRY> -->
## 0.1.99
* chore(deps): add ipywidgets and anywidget dependencies for cell monitoring by @rao23 in #468
* feat(runtime-profile): executor configuration and machine type selection by @aditee-accenture in #460
<!-- <END NEW CHANGELOG ENTRY> -->

<!-- <START NEW CHANGELOG ENTRY> -->
## 0.1.98
* feat(Runtime profile): tier config by @srinivasan-acn in #459
* feat(runtime-profile): additional configuration static UI by @srinivasan-acn in #458
* feat(runtime-profile): section detail reusable component by @srinivasan-acn in #457
* Common Settings Component & Runtime profile listing UI by @srinivasan-acn in #455
* feat: add runtime profile configuration interface by @srinivasan-acn in #454
* feat: Added Create Runtime Profile UI form Skeleton by @srinivasan-acn in #450
* Add support for displaying Dataproc notifications via Jupyter Events by @ojarjur in #444
* Feature flag setup and new settings page layout for Runtime Profiles by @srinivasan-acn in #443
* Increase timeout to 120 seconds in Playwright config by @srinivasan-acn in #442
* Fixed usage of display name as data source for fetching BigQuery Data by @srinivasan-acn in #411
* Fix failing kokoro test runs by @srinivasan-acn in #439
* Add container_properties to presubmit by @dparikh in #438
* Add Docker image to continuous.cfg by @dparikh in #437
<!-- <END NEW CHANGELOG ENTRY> -->
<!-- <START NEW CHANGELOG ENTRY> -->
## 0.1.96
* Bug fix/BigQuery Datasets are not loading for some regions by @srinivasan-acn in #351
<!-- <END NEW CHANGELOG ENTRY> -->

<!-- <START NEW CHANGELOG ENTRY> -->
## 0.1.95
* Bug fix/create runtime template widget getting blank on jupyter 3.x by @srinivasan-acn in #341
* Fix: datatype fix due to conflicting versions by @aditee-accenture in #340
* Remove the project_number field from the credentials handler response by @ojarjur in #339
<!-- <END NEW CHANGELOG ENTRY> -->

<!-- <START NEW CHANGELOG ENTRY> -->
## 0.1.94
* fix: Fix bigQuery enable Api hyperlink by @aditee-accenture in #314
* Filter jupyter templates as part of runtime templates listing by @aditee-accenture in #320
* Batches-network-loader-fix by @aditee-accenture in #312
* BigQuery API not enabled - Customer Issue fixed. by @srinivasan-acn in #315
* Staged Bucket and Metastore Service Listing changes by @srinivasan-acn in #316
* Staging Bucket and Metastore Changes by @srinivasan-acn in #323
* Runtime Template - staging bucket error css fix by @aditee-accenture in #325
<!-- <END NEW CHANGELOG ENTRY> -->

<!-- <START NEW CHANGELOG ENTRY> -->
## 0.1.93
* Lightning Engine Changes for Batches by @srinivasan-acn in #307
* Sparkmonitor Build Integration by @rao23 in #309
* Lightning Engine Changes for Sessions and Runtime Templates. by @srinivasan-acn in #308
<!-- <END NEW CHANGELOG ENTRY> -->

<!-- <START NEW CHANGELOG ENTRY> -->
## 0.1.92
* Metastore catalog name change by @aditee-accenture in #303
* Kernel starting status visibility by @aditee-accenture in #306
<!-- <END NEW CHANGELOG ENTRY> -->

<!-- <START NEW CHANGELOG ENTRY> -->
## 0.1.91
* Prompt-change-for-new-plugin-version by @aditee-accenture in #282
* Batches-subnetwork-gpa-error-fix by @aditee-accenture in #283
* Dynamic Changes in Spark Properties Inputs by @srinivasan-acn in #291
* DataCatalog API to Dataplex API conversion by @srinivasan-acn in #290
* Feature- Add Biglake metastore to Runtime templates by @srinivasan-acn in #293
* Dataset explorer Optimization Changes / Test Case Added by @srinivasan-acn in #294
* Bug Fix as part of Bug Bash for 0.1.91 release by @srinivasan-acn in #295
* Bug Fix as part of Bug Bash for 0.1.91 release by @srinivasan-acn in #296
* Error handling Fix - 0.1.91 Release by @srinivasan-acn in #297
* BigQuery Dataset explorer expands flaky issue fix by @amatheen in #298
<!-- <END NEW CHANGELOG ENTRY> -->

<!-- <START NEW CHANGELOG ENTRY> -->
## 0.1.90
* login module code changes by @aditee-accenture in #274
* Login module changes new by @aditee-accenture in #276
* checking and providing notification to user if dataproc, bigquery API not enabled by @saranyaloganathan23 in #267
* bigquery-panel-error-fix by @aditee-accenture in #279
* fix-subnetwork-error by @aditee-accenture in #280
* Regenerate third-party-licenses.txt by @bansalaayushi23 in #285
* Add kernel_gateway_project_number config by @ptch314 in #287
* Scheduler-dependency-change by @aditee-accenture in #281
* Disabling Project ID Dropdown by @srinivasan-acn in #288
<!-- <END NEW CHANGELOG ENTRY> -->

<!-- <START NEW CHANGELOG ENTRY> -->
## 0.1.89
* remove seemingly unnecessary step in create_and_run_notebook and notebook_scheduler ui test by @ptch314 in #255
* Address slowness in loading jupyterlab when plugin is installed by @saranyaloganathan23 in #260
* Change all toasts messages to the Jupyter notification by @saranyaloganathan23 in #261
* Dataproc serverless notebook section name change by @saranyaloganathan23 in #258
* Css fixes and settings name changes by @saranyaloganathan23 in #265
* runtime template staging bucket by @aditee-accenture in #266
* Batches-toast-message-fix by @aditee-accenture in #269
* Bug Fix: Implemented the server side pagination for listing the batches. by @shreyas-ls in #259
* Bug fix: Spark property spark.task.resource.gpu.amount is setting to default by @shreyas-ls in #257
* fix: filter dataproc:internal property from batches by @aditee-accenture in #271
* batch-error-msg-change by @aditee-accenture in #270
<!-- <END NEW CHANGELOG ENTRY> -->

<!-- <START NEW CHANGELOG ENTRY> -->
## 0.1.88
* Defaulting execution config to service account. by @shreyas-ls in #253
<!-- <END NEW CHANGELOG ENTRY> -->

<!-- <START NEW CHANGELOG ENTRY> -->
## 0.1.87
* Modified Runtime Version field from textbox to dropdown for Runtime Templates and Batches by @aditee-accenture in #242
* Added Runtime version 2.3 to dropdown for Batches and RT by @aditee-accenture in #246
* Check Plugin version and inform the user about the availability of the new version. by @shreyas-ls in #243
* Modified Runtime Templates user account as default option and implemented EUC for batches by @aditee-accenture in #244
* Updated the options for the bigquery dataset table. by @shreyas-ls in #245
* Updated the kernel status position in the tool bar by @shreyas-ls in #248
* Fixed the alignment of the bigquery table attributes. by @shreyas-ls in #249
* Version bump v0.1.87 by @ptch314 in #250
* Updated bigQueryWidget.tsx by @Shubha-accenture in #251
* Update bigQueryWidget.tsx to remove Preview label for Dataset Explorer by @Shubha-accenture in #252
<!-- <END NEW CHANGELOG ENTRY> -->

<!-- <START NEW CHANGELOG ENTRY> -->
## 0.1.86
* Increase gateway retry interval, retry max, and request timeouts by @jinnthehuman in #233, #237, #238
* Modifications to Runtime template UI by @aditee-accenture in #239
* Modifications to Runtime template list UI by @aditee-accenture in #240
<!-- <END NEW CHANGELOG ENTRY> -->

<!-- <START NEW CHANGELOG ENTRY> -->
## 0.1.85
* Personal Authentication Implementation in runtime templates by @saranyaloganathan23 in https://github.com/GoogleCloudDataproc/dataproc-jupyter-plugin/pull/226
* Bigquery API check by @aditee-accenture in https://github.com/GoogleCloudDataproc/dataproc-jupyter-plugin/pull/224
* Check resource manager api by @saranyaloganathan23 in https://github.com/GoogleCloudDataproc/dataproc-jupyter-plugin/pull/225
<!-- <END NEW CHANGELOG ENTRY> -->

<!-- <START NEW CHANGELOG ENTRY> -->
## 0.1.84
* Create separate flags for enabling/disabling each preview feature in isolation. by @saranyaloganathan23 in https://github.com/GoogleCloudDataproc/dataproc-jupyter-plugin/pull/196
* Session details scroll fix by @Gangulareddy120 in https://github.com/GoogleCloudDataproc/dataproc-jupyter-plugin/pull/215
* Bugfix: Included network name in the toast when subnets are not available by @aditee-accenture in https://github.com/GoogleCloudDataproc/dataproc-jupyter-plugin/pull/217
* Notebook Templates - change bigframes quickstart url by @NiloFreitas in https://github.com/GoogleCloudDataproc/dataproc-jupyter-plugin/pull/219
* Removing bigframe dependency by @saranyaloganathan23 in https://github.com/GoogleCloudDataproc/dataproc-jupyter-plugin/pull/220
* Project region validation for user inputs in jupyter lab by @saranyaloganathan23 in https://github.com/GoogleCloudDataproc/dataproc-jupyter-plugin/pull/216
* Modified code to Check if Composer API  is enabled while creating/listing schedule by @aditee-accenture in https://github.com/GoogleCloudDataproc/dataproc-jupyter-plugin/pull/218
<!-- <END NEW CHANGELOG ENTRY> -->
