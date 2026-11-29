-- Seed 63 bilingual ZUNE email event templates (126 published locale versions).
-- Safe to re-run: existing notification type settings and published template versions are preserved.
begin;

with seed(type_key,name,description,priority) as (
 values
('order_received','Order Received','ZUNE email event template: Order Received','high'),
('order_confirmed','Order Confirmed','ZUNE email event template: Order Confirmed','high'),
('order_accepted','Order Accepted','ZUNE email event template: Order Accepted','high'),
('order_rejected','Order Rejected','ZUNE email event template: Order Rejected','high'),
('order_processing','Order Processing','ZUNE email event template: Order Processing','high'),
('order_ready','Order Ready','ZUNE email event template: Order Ready','high'),
('order_driver_assigned','Order Driver Assigned','ZUNE email event template: Order Driver Assigned','high'),
('order_picked_up','Order Picked Up','ZUNE email event template: Order Picked Up','high'),
('order_shipped','Order Shipped','ZUNE email event template: Order Shipped','high'),
('order_out_for_delivery','Order Out For Delivery','ZUNE email event template: Order Out For Delivery','high'),
('order_delivered','Order Delivered','ZUNE email event template: Order Delivered','high'),
('order_cancelled','Order Cancelled','ZUNE email event template: Order Cancelled','high'),
('order_return_requested','Order Return Requested','ZUNE email event template: Order Return Requested','high'),
('order_return_approved','Order Return Approved','ZUNE email event template: Order Return Approved','high'),
('order_return_rejected','Order Return Rejected','ZUNE email event template: Order Return Rejected','high'),
('payment_initiated','Payment Initiated','ZUNE email event template: Payment Initiated','high'),
('payment_successful','Payment Successful','ZUNE email event template: Payment Successful','high'),
('payment_failed','Payment Failed','ZUNE email event template: Payment Failed','critical'),
('payment_pending','Payment Pending','ZUNE email event template: Payment Pending','high'),
('payment_confirmed','Payment Confirmed','ZUNE email event template: Payment Confirmed','high'),
('refund_initiated','Refund Initiated','ZUNE email event template: Refund Initiated','normal'),
('refund_completed','Refund Completed','ZUNE email event template: Refund Completed','normal'),
('payment_adjusted','Payment Adjusted','ZUNE email event template: Payment Adjusted','high'),
('seller_application_received','Seller Application Received','ZUNE email event template: Seller Application Received','normal'),
('seller_application_approved','Seller Application Approved','ZUNE email event template: Seller Application Approved','normal'),
('seller_application_rejected','Seller Application Rejected','ZUNE email event template: Seller Application Rejected','normal'),
('seller_store_created','Seller Store Created','ZUNE email event template: Seller Store Created','normal'),
('seller_new_order','Seller New Order','ZUNE email event template: Seller New Order','normal'),
('seller_order_cancelled','Seller Order Cancelled','ZUNE email event template: Seller Order Cancelled','high'),
('seller_payout_processed','Seller Payout Processed','ZUNE email event template: Seller Payout Processed','normal'),
('driver_account_approved','Driver Account Approved','ZUNE email event template: Driver Account Approved','normal'),
('driver_delivery_assigned','Driver Delivery Assigned','ZUNE email event template: Driver Delivery Assigned','normal'),
('driver_delivery_changed','Driver Delivery Changed','ZUNE email event template: Driver Delivery Changed','normal'),
('driver_delivery_cancelled','Driver Delivery Cancelled','ZUNE email event template: Driver Delivery Cancelled','normal'),
('driver_delivery_completed','Driver Delivery Completed','ZUNE email event template: Driver Delivery Completed','normal'),
('wallet_credited','Wallet Credited','ZUNE email event template: Wallet Credited','normal'),
('wallet_debited','Wallet Debited','ZUNE email event template: Wallet Debited','normal'),
('wallet_frozen','Wallet Frozen','ZUNE email event template: Wallet Frozen','normal'),
('wallet_unfrozen','Wallet Unfrozen','ZUNE email event template: Wallet Unfrozen','normal'),
('withdrawal_requested','Withdrawal Requested','ZUNE email event template: Withdrawal Requested','high'),
('withdrawal_approved','Withdrawal Approved','ZUNE email event template: Withdrawal Approved','high'),
('withdrawal_rejected','Withdrawal Rejected','ZUNE email event template: Withdrawal Rejected','high'),
('withdrawal_paid','Withdrawal Paid','ZUNE email event template: Withdrawal Paid','high'),
('withdrawal_failed','Withdrawal Failed','ZUNE email event template: Withdrawal Failed','critical'),
('verification_submitted','Verification Submitted','ZUNE email event template: Verification Submitted','normal'),
('verification_approved','Verification Approved','ZUNE email event template: Verification Approved','normal'),
('verification_rejected','Verification Rejected','ZUNE email event template: Verification Rejected','normal'),
('account_welcome','Account Welcome','ZUNE email event template: Account Welcome','normal'),
('account_email_changed','Account Email Changed','ZUNE email event template: Account Email Changed','normal'),
('account_password_changed','Account Password Changed','ZUNE email event template: Account Password Changed','normal'),
('account_password_reset','Account Password Reset','ZUNE email event template: Account Password Reset','normal'),
('account_locked','Account Locked','ZUNE email event template: Account Locked','critical'),
('security_new_login','Security New Login','ZUNE email event template: Security New Login','critical'),
('security_suspicious_activity','Security Suspicious Activity','ZUNE email event template: Security Suspicious Activity','critical'),
('security_unauthorized_access','Security Unauthorized Access','ZUNE email event template: Security Unauthorized Access','critical'),
('security_admin_alert','Security Admin Alert','ZUNE email event template: Security Admin Alert','critical'),
('admin_order_alert','Admin Order Alert','ZUNE email event template: Admin Order Alert','critical'),
('admin_payment_alert','Admin Payment Alert','ZUNE email event template: Admin Payment Alert','critical'),
('admin_withdrawal_alert','Admin Withdrawal Alert','ZUNE email event template: Admin Withdrawal Alert','critical'),
('admin_seller_application_alert','Admin Seller Application Alert','ZUNE email event template: Admin Seller Application Alert','critical'),
('admin_delivery_failure','Admin Delivery Failure','ZUNE email event template: Admin Delivery Failure','critical'),
('system_service_degraded','System Service Degraded','ZUNE email event template: System Service Degraded','critical'),
('system_service_restored','System Service Restored','ZUNE email event template: System Service Restored','normal')
)
insert into public.notification_types(type_key,name,description,priority,allowed_channels,is_system)
select type_key,name,description,priority,array['email','in_app','push']::text[],true from seed
on conflict(type_key) do nothing;

with seed(type_key,locale,subject,title,body,action_label) as (
 values
('order_received','sw','Tumepokea oda yako','Oda yako imepokelewa','Tumepokea oda yako {{order_id}}. Tunakujulisha hatua zinazofuata kadri oda inavyoendelea.','Angalia oda'),
('order_received','en','We received your order','Your order has been received','We have received order {{order_id}}. We will keep you updated as it progresses.','View order'),
('order_confirmed','sw','Oda yako imethibitishwa','Oda imethibitishwa','Oda {{order_id}} imethibitishwa. Asante kwa kuchagua ZUNE.','Fuatilia oda'),
('order_confirmed','en','Your order is confirmed','Order confirmed','Order {{order_id}} has been confirmed. Thank you for choosing ZUNE.','Track order'),
('order_accepted','sw','Muuzaji amekubali oda','Oda imekubaliwa','Muuzaji amekubali oda {{order_id}} na maandalizi yanaendelea.','Angalia oda'),
('order_accepted','en','Seller accepted your order','Order accepted','The seller has accepted order {{order_id}} and preparation is underway.','View order'),
('order_rejected','sw','Oda haikukubaliwa','Oda haikukubaliwa','Oda {{order_id}} haikukubaliwa. Sababu: {{reason}}. Tafadhali angalia maelezo ya oda.','Angalia maelezo'),
('order_rejected','en','Your order was not accepted','Order not accepted','Order {{order_id}} was not accepted. Reason: {{reason}}. Please review the order details.','Review details'),
('order_processing','sw','Oda yako inashughulikiwa','Maandalizi ya oda yanaendelea','Oda {{order_id}} sasa inashughulikiwa na muuzaji.','Fuatilia oda'),
('order_processing','en','Your order is being processed','Order processing','Order {{order_id}} is now being prepared by the seller.','Track order'),
('order_ready','sw','Oda yako iko tayari','Oda iko tayari','Oda {{order_id}} iko tayari kwa hatua inayofuata ya usafirishaji au kuchukuliwa.','Angalia oda'),
('order_ready','en','Your order is ready','Order ready','Order {{order_id}} is ready for the next delivery or collection step.','View order'),
('order_driver_assigned','sw','Dereva amepewa oda yako','Dereva amepangiwa oda','{{driver_name}} amepangiwa kupeleka oda {{order_id}}.','Fuatilia dereva'),
('order_driver_assigned','en','A driver has been assigned','Driver assigned','{{driver_name}} has been assigned to deliver order {{order_id}}.','Track delivery'),
('order_picked_up','sw','Oda imechukuliwa','Oda imechukuliwa na dereva','Dereva amechukua oda {{order_id}}. Usafirishaji unaendelea.','Fuatilia oda'),
('order_picked_up','en','Your order has been picked up','Order picked up','The driver has picked up order {{order_id}}. Delivery is underway.','Track order'),
('order_shipped','sw','Oda yako imesafirishwa','Oda iko njiani','Oda {{order_id}} imesafirishwa kuelekea {{delivery_address}}.','Fuatilia usafirishaji'),
('order_shipped','en','Your order has shipped','Your order is on the way','Order {{order_id}} has shipped to {{delivery_address}}.','Track shipment'),
('order_out_for_delivery','sw','Oda yako inaletwa sasa','Oda iko njiani kuletwa','Dereva yuko njiani kuleta oda {{order_id}}. Tafadhali jiandae kupokea.','Fuatilia dereva'),
('order_out_for_delivery','en','Your order is out for delivery','Your order is arriving','The driver is on the way with order {{order_id}}. Please be ready to receive it.','Track driver'),
('order_delivered','sw','Oda yako imefikishwa','Oda imefikishwa salama','Oda {{order_id}} imewekewa alama kuwa imefikishwa. Tunatumaini umefurahia huduma.','Angalia oda'),
('order_delivered','en','Your order has been delivered','Order delivered','Order {{order_id}} has been marked as delivered. We hope you enjoyed the experience.','View order'),
('order_cancelled','sw','Oda imeghairiwa','Oda imeghairiwa','Oda {{order_id}} imeghairiwa. Sababu: {{reason}}. Ikiwa malipo yalifanyika, taarifa ya marejesho itatumwa inapohusika.','Angalia oda'),
('order_cancelled','en','Your order was cancelled','Order cancelled','Order {{order_id}} has been cancelled. Reason: {{reason}}. If payment was made, refund updates will follow where applicable.','View order'),
('order_return_requested','sw','Ombi la kurejesha bidhaa limepokelewa','Ombi la kurejesha limepokelewa','Tumepokea ombi la kurejesha bidhaa kwa oda {{order_id}}.','Angalia ombi'),
('order_return_requested','en','Return request received','We received your return request','We have received a return request for order {{order_id}}.','View request'),
('order_return_approved','sw','Ombi la kurejesha limekubaliwa','Marejesho ya bidhaa yamekubaliwa','Ombi lako la kurejesha bidhaa kwa oda {{order_id}} limekubaliwa. Maelekezo yatafuata.','Angalia maelekezo'),
('order_return_approved','en','Your return was approved','Return approved','Your return request for order {{order_id}} has been approved. Next steps will follow.','View instructions'),
('order_return_rejected','sw','Ombi la kurejesha limekataliwa','Ombi la kurejesha limekataliwa','Ombi la kurejesha bidhaa kwa oda {{order_id}} limekataliwa. Sababu: {{reason}}.','Angalia maelezo'),
('order_return_rejected','en','Your return was declined','Return declined','The return request for order {{order_id}} was declined. Reason: {{reason}}.','View details'),
('payment_initiated','sw','Malipo yameanzishwa','Subiri uthibitisho wa malipo','Ombi la malipo la {{amount}} kwa oda {{order_id}} limeanzishwa.','Angalia malipo'),
('payment_initiated','en','Payment initiated','Payment is being processed','A payment request for {{amount}} for order {{order_id}} has been initiated.','View payment'),
('payment_successful','sw','Malipo yamefanikiwa','Tumepokea malipo yako','Malipo ya {{amount}} kwa oda {{order_id}} yamefanikiwa. Asante.','Angalia risiti'),
('payment_successful','en','Payment successful','We received your payment','Your payment of {{amount}} for order {{order_id}} was successful. Thank you.','View receipt'),
('payment_failed','sw','Malipo hayakufanikiwa','Malipo yameshindwa','Malipo ya {{amount}} kwa oda {{order_id}} hayakufanikiwa. Sababu: {{reason}}. Unaweza kujaribu tena.','Jaribu tena'),
('payment_failed','en','Payment unsuccessful','Your payment failed','Your payment of {{amount}} for order {{order_id}} was unsuccessful. Reason: {{reason}}. You can try again.','Try again'),
('payment_pending','sw','Malipo yanasubiri uthibitisho','Malipo bado yanasubiri','Malipo ya {{amount}} kwa kumbukumbu {{transaction_id}} yanasubiri uthibitisho.','Angalia hali'),
('payment_pending','en','Payment pending','Your payment is awaiting confirmation','The payment of {{amount}} with reference {{transaction_id}} is awaiting confirmation.','Check status'),
('payment_confirmed','sw','Malipo yamethibitishwa','Malipo yamethibitishwa','Malipo yako yenye kumbukumbu {{transaction_id}} yamethibitishwa.','Angalia historia'),
('payment_confirmed','en','Payment confirmed','Payment confirmed','Your payment with reference {{transaction_id}} has been confirmed.','View history'),
('refund_initiated','sw','Marejesho yameanzishwa','Mchakato wa marejesho umeanza','Marejesho ya {{amount}} kwa oda {{order_id}} yameanzishwa.','Fuatilia marejesho'),
('refund_initiated','en','Refund initiated','Your refund has started','A refund of {{amount}} for order {{order_id}} has been initiated.','Track refund'),
('refund_completed','sw','Marejesho yamekamilika','Fedha zimerejeshwa','Marejesho ya {{amount}} kwa oda {{order_id}} yamekamilika.','Angalia salio'),
('refund_completed','en','Refund completed','Your refund is complete','Your refund of {{amount}} for order {{order_id}} has been completed.','View balance'),
('payment_adjusted','sw','Marekebisho ya malipo yamefanyika','Taarifa ya marekebisho ya malipo','Marekebisho ya {{amount}} yamefanyika kwenye kumbukumbu {{transaction_id}}. Maelezo: {{reason}}.','Angalia muamala'),
('payment_adjusted','en','Payment adjustment made','Payment adjustment notice','An adjustment of {{amount}} was made to transaction {{transaction_id}}. Details: {{reason}}.','View transaction'),
('seller_application_received','sw','Tumepokea ombi lako la Seller','Ombi lako limepokelewa','Tumepokea ombi lako la kujiunga na ZUNE kama Seller. Timu yetu italikagua na kukutumia mrejesho.','Angalia ombi'),
('seller_application_received','en','Seller application received','We received your application','We received your application to join ZUNE as a seller. Our team will review it and update you.','View application'),
('seller_application_approved','sw','Ombi lako la Seller limekubaliwa','Karibu ZUNE Seller','Ombi lako limekubaliwa. Akaunti na duka lako la ZUNE viko tayari kuendelea na hatua zinazofuata.','Fungua Seller Dashboard'),
('seller_application_approved','en','Your seller application is approved','Welcome to ZUNE Seller','Your application has been approved. Your ZUNE seller account and store are ready for the next steps.','Open seller dashboard'),
('seller_application_rejected','sw','Ombi lako la Seller halijakubaliwa','Ombi halijakubaliwa','Ombi lako la Seller halijakubaliwa. Sababu: {{reason}}. Unaweza kupitia maelekezo na kuwasilisha upya inapohusika.','Angalia maelezo'),
('seller_application_rejected','en','Your seller application was declined','Application not approved','Your seller application was not approved. Reason: {{reason}}. Review the guidance and resubmit where applicable.','View details'),
('seller_store_created','sw','Duka lako la ZUNE limefunguliwa','Duka lako liko tayari','Duka {{store_name}} limeundwa kwa akaunti yako ya Seller.','Fungua duka'),
('seller_store_created','en','Your ZUNE store is ready','Your store has been created','Store {{store_name}} has been created for your seller account.','Open store'),
('seller_new_order','sw','Umepokea oda mpya','Oda mpya imeingia dukani','Duka lako limepokea oda {{order_id}} yenye thamani ya {{amount}}. Tafadhali kagua na uanze maandalizi.','Fungua oda'),
('seller_new_order','en','You received a new order','A new store order arrived','Your store received order {{order_id}} worth {{amount}}. Please review and begin processing.','Open order'),
('seller_order_cancelled','sw','Oda ya duka lako imeghairiwa','Oda imeghairiwa','Oda {{order_id}} ya duka lako imeghairiwa. Sababu: {{reason}}.','Angalia oda'),
('seller_order_cancelled','en','A store order was cancelled','Order cancelled','Order {{order_id}} for your store has been cancelled. Reason: {{reason}}.','View order'),
('seller_payout_processed','sw','Malipo yako ya Seller yametumwa','Payout imeshughulikiwa','Payout ya {{amount}} kwa kumbukumbu {{payout_id}} imeshughulikiwa.','Angalia wallet'),
('seller_payout_processed','en','Your seller payout was processed','Payout processed','Your payout of {{amount}} with reference {{payout_id}} has been processed.','View wallet'),
('driver_account_approved','sw','Akaunti yako ya Driver imeidhinishwa','Karibu ZUNE Driver','Akaunti yako ya Driver imeidhinishwa. Sasa unaweza kuendelea na hatua za kupokea kazi kulingana na hali ya akaunti.','Fungua Driver Dashboard'),
('driver_account_approved','en','Your driver account is approved','Welcome to ZUNE Driver','Your driver account has been approved. You can now proceed to receive jobs according to your account status.','Open driver dashboard'),
('driver_delivery_assigned','sw','Umepangiwa delivery mpya','Delivery mpya imekupangiwa','Umepangiwa kupeleka oda {{order_id}} kwenda {{delivery_address}}.','Angalia delivery'),
('driver_delivery_assigned','en','A new delivery is assigned to you','New delivery assigned','You have been assigned to deliver order {{order_id}} to {{delivery_address}}.','View delivery'),
('driver_delivery_changed','sw','Maelezo ya delivery yamebadilika','Delivery imesasishwa','Maelezo ya delivery ya oda {{order_id}} yamebadilika. Tafadhali kagua taarifa mpya.','Kagua delivery'),
('driver_delivery_changed','en','Delivery details changed','Your delivery was updated','Delivery details for order {{order_id}} have changed. Please review the latest information.','Review delivery'),
('driver_delivery_cancelled','sw','Delivery imeghairiwa','Kazi ya delivery imeghairiwa','Kazi ya kupeleka oda {{order_id}} imeghairiwa. Sababu: {{reason}}.','Angalia kazi'),
('driver_delivery_cancelled','en','Delivery cancelled','Your delivery task was cancelled','The delivery task for order {{order_id}} was cancelled. Reason: {{reason}}.','View tasks'),
('driver_delivery_completed','sw','Delivery imekamilika','Umefanikisha delivery','Delivery ya oda {{order_id}} imewekwa kuwa imekamilika. Asante kwa huduma yako.','Angalia historia'),
('driver_delivery_completed','en','Delivery completed','You completed the delivery','Delivery for order {{order_id}} has been marked complete. Thank you for your service.','View history'),
('wallet_credited','sw','Wallet yako imeongezewa fedha','Fedha zimeingia kwenye wallet','Wallet yako imeongezewa {{amount}}. Salio jipya: {{balance}}.','Angalia wallet'),
('wallet_credited','en','Your wallet was credited','Funds added to your wallet','Your wallet was credited with {{amount}}. New balance: {{balance}}.','View wallet'),
('wallet_debited','sw','Fedha zimetolewa kwenye wallet','Wallet imetumika','Kiasi cha {{amount}} kimetolewa kwenye wallet yako. Salio lililobaki: {{balance}}.','Angalia wallet'),
('wallet_debited','en','Your wallet was debited','Wallet debit notice','An amount of {{amount}} was deducted from your wallet. Remaining balance: {{balance}}.','View wallet'),
('wallet_frozen','sw','Wallet yako imesimamishwa kwa muda','Wallet imesitishwa','Wallet yako imesitishwa kwa muda. Sababu: {{reason}}. Wasiliana na Support ikiwa unahitaji msaada.','Wasiliana na Support'),
('wallet_frozen','en','Your wallet has been frozen','Wallet temporarily frozen','Your wallet has been temporarily frozen. Reason: {{reason}}. Contact Support if you need assistance.','Contact support'),
('wallet_unfrozen','sw','Wallet yako imefunguliwa','Wallet imerudishwa kazini','Wallet yako imefunguliwa na huduma za wallet zinaweza kuendelea kulingana na masharti.','Fungua wallet'),
('wallet_unfrozen','en','Your wallet has been unfrozen','Wallet access restored','Your wallet has been unfrozen and wallet services may continue subject to applicable rules.','Open wallet'),
('withdrawal_requested','sw','Ombi la kutoa fedha limepokelewa','Withdrawal imeombwa','Tumepokea ombi lako la kutoa {{amount}}. Kumbukumbu: {{withdrawal_id}}.','Fuatilia ombi'),
('withdrawal_requested','en','Withdrawal request received','Withdrawal requested','We received your request to withdraw {{amount}}. Reference: {{withdrawal_id}}.','Track request'),
('withdrawal_approved','sw','Withdrawal yako imeidhinishwa','Ombi la withdrawal limeidhinishwa','Ombi la kutoa {{amount}} limeidhinishwa na linaendelea kwenye hatua ya malipo.','Angalia withdrawal'),
('withdrawal_approved','en','Your withdrawal was approved','Withdrawal approved','Your withdrawal request for {{amount}} has been approved and is moving to payout.','View withdrawal'),
('withdrawal_rejected','sw','Withdrawal yako imekataliwa','Ombi la withdrawal limekataliwa','Ombi la kutoa {{amount}} limekataliwa. Sababu: {{reason}}. Fedha zimerudishwa kwenye salio pale inapohusika.','Angalia maelezo'),
('withdrawal_rejected','en','Your withdrawal was declined','Withdrawal declined','Your withdrawal request for {{amount}} was declined. Reason: {{reason}}. Funds are returned to your balance where applicable.','View details'),
('withdrawal_paid','sw','Withdrawal imelipwa','Fedha zako zimetumwa','Malipo ya withdrawal ya {{amount}} yamekamilika. Kumbukumbu: {{withdrawal_id}}.','Angalia wallet'),
('withdrawal_paid','en','Withdrawal paid','Your funds have been paid','Your withdrawal payment of {{amount}} is complete. Reference: {{withdrawal_id}}.','View wallet'),
('withdrawal_failed','sw','Malipo ya withdrawal yameshindwa','Withdrawal haikufanikiwa','Malipo ya withdrawal ya {{amount}} hayakufanikiwa. Sababu: {{reason}}. Ombi litashughulikiwa kulingana na utaratibu wa kurejesha fedha.','Angalia hali'),
('withdrawal_failed','en','Withdrawal payout failed','Withdrawal was unsuccessful','The payout for {{amount}} was unsuccessful. Reason: {{reason}}. The request will be handled under the funds-return process.','Check status'),
('verification_submitted','sw','Nyaraka zako zimepokelewa','Ombi la uthibitisho limepokelewa','Tumepokea nyaraka zako za uthibitisho. Timu yetu itazikagua.','Angalia uthibitisho'),
('verification_submitted','en','Your documents were received','Verification submitted','We received your verification documents. Our team will review them.','View verification'),
('verification_approved','sw','Uthibitisho wako umeidhinishwa','Akaunti yako imethibitishwa','Hongera! Uthibitisho wa akaunti yako umekamilika kwa mafanikio.','Fungua akaunti'),
('verification_approved','en','Your verification is approved','Your account is verified','Congratulations! Your account verification has been approved.','Open account'),
('verification_rejected','sw','Uthibitisho haujakubaliwa','Nyaraka zinahitaji kurekebishwa','Nyaraka zako za uthibitisho hazijakubaliwa. Sababu: {{reason}}. Unaweza kuwasilisha nyaraka sahihi tena.','Wasilisha tena'),
('verification_rejected','en','Verification needs attention','Your documents were not approved','Your verification documents were not approved. Reason: {{reason}}. You can submit corrected documents.','Resubmit documents'),
('account_welcome','sw','Karibu ZUNE','Karibu kwenye ZUNE','Akaunti yako imetengenezwa kwa mafanikio. Tunafurahi kuwa nawe kwenye ZUNE.','Fungua akaunti'),
('account_welcome','en','Welcome to ZUNE','Welcome aboard','Your account has been created successfully. We are glad to have you on ZUNE.','Open account'),
('account_email_changed','sw','Barua pepe ya akaunti imebadilishwa','Email imebadilishwa','Anwani ya barua pepe ya akaunti yako imebadilishwa. Ikiwa hukufanya mabadiliko haya, linda akaunti yako mara moja.','Linda akaunti'),
('account_email_changed','en','Your account email was changed','Email address changed','The email address on your account was changed. If you did not make this change, secure your account immediately.','Secure account'),
('account_password_changed','sw','Nenosiri lako limebadilishwa','Nenosiri limebadilishwa','Nenosiri la akaunti yako limebadilishwa. Ikiwa hukufanya mabadiliko haya, wasiliana na Support mara moja.','Linda akaunti'),
('account_password_changed','en','Your password was changed','Password changed','Your account password was changed. If you did not make this change, contact Support immediately.','Secure account'),
('account_password_reset','sw','Ombi la kubadilisha nenosiri','Weka nenosiri jipya','Tumepokea ombi la kuweka upya nenosiri. Tumia kiungo salama kilichotolewa kukamilisha hatua hii.','Weka upya nenosiri'),
('account_password_reset','en','Password reset requested','Reset your password','We received a password reset request. Use the secure link provided to complete this action.','Reset password'),
('account_locked','sw','Akaunti yako imefungwa kwa usalama','Akaunti imesitishwa','Akaunti yako imefungwa kwa muda kwa sababu za usalama. Sababu: {{reason}}.','Wasiliana na Support'),
('account_locked','en','Your account was locked','Account security lock','Your account has been temporarily locked for security reasons. Reason: {{reason}}.','Contact support'),
('security_new_login','sw','Kuingia upya kwenye akaunti yako','Kuingia kwenye akaunti kumegunduliwa','Kuingia kwenye akaunti yako kumegunduliwa kutoka {{device}} · {{location}}. Ikiwa si wewe, linda akaunti yako.','Kagua usalama'),
('security_new_login','en','New sign-in to your account','We detected a sign-in','A sign-in to your account was detected from {{device}} · {{location}}. If this was not you, secure your account.','Review security'),
('security_suspicious_activity','sw','Tahadhari ya shughuli isiyo ya kawaida','Shughuli isiyo ya kawaida imegunduliwa','Mfumo umegundua shughuli inayohitaji ukaguzi: {{details}}. Ikiwa si wewe, linda akaunti yako.','Kagua shughuli'),
('security_suspicious_activity','en','Unusual activity alert','Unusual activity detected','Our system detected activity that needs your attention: {{details}}. If this was not you, secure your account.','Review activity'),
('security_unauthorized_access','sw','Jaribio la ufikiaji usioruhusiwa','Jaribio la usalama limezuiwa','Mfumo umezuia jaribio la ufikiaji usioruhusiwa. Maelezo: {{details}}.','Kagua usalama'),
('security_unauthorized_access','en','Unauthorized access attempt','A security attempt was blocked','Our system blocked an unauthorized access attempt. Details: {{details}}.','Review security'),
('security_admin_alert','sw','Tahadhari muhimu ya usalama wa ZUNE','Tahadhari ya usalama kwa Admin','Tukio muhimu la usalama limegunduliwa: {{details}}. Tafadhali kagua mara moja.','Fungua Security Center'),
('security_admin_alert','en','Critical ZUNE security alert','Admin security alert','A critical security event was detected: {{details}}. Please review immediately.','Open Security Center'),
('admin_order_alert','sw','Tukio jipya la oda linahitaji uangalizi','Taarifa ya oda kwa Admin','Tukio la oda {{order_id}} limetokea. Hali: {{status}}. Tafadhali kagua ikiwa hatua ya Admin inahitajika.','Fungua Orders'),
('admin_order_alert','en','Order event needs attention','Admin order update','An event occurred for order {{order_id}}. Status: {{status}}. Review if admin action is required.','Open orders'),
('admin_payment_alert','sw','Tukio la malipo linahitaji ukaguzi','Taarifa ya malipo kwa Admin','Muamala {{transaction_id}} wa {{amount}} unahitaji ukaguzi. Maelezo: {{details}}.','Fungua Payments'),
('admin_payment_alert','en','Payment event needs review','Admin payment update','Transaction {{transaction_id}} for {{amount}} needs review. Details: {{details}}.','Open payments'),
('admin_withdrawal_alert','sw','Ombi la withdrawal linahitaji hatua','Withdrawal inasubiri Admin','Ombi {{withdrawal_id}} la {{amount}} linahitaji ukaguzi au idhini ya Admin.','Fungua Withdrawals'),
('admin_withdrawal_alert','en','Withdrawal requires admin action','Withdrawal awaiting admin','Withdrawal {{withdrawal_id}} for {{amount}} requires admin review or approval.','Open withdrawals'),
('admin_seller_application_alert','sw','Ombi jipya la Seller linahitaji ukaguzi','Ombi la Seller linasubiri','Ombi la Seller kutoka {{seller_name}} limewasilishwa na linasubiri ukaguzi.','Kagua maombi'),
('admin_seller_application_alert','en','New seller application to review','Seller application pending','A seller application from {{seller_name}} has been submitted and is awaiting review.','Review applications'),
('admin_delivery_failure','sw','Ujumbe wa ZUNE umeshindwa kutumwa','Delivery ya notification imeshindwa','Ujumbe {{notification_id}} umeshindwa kutumwa kupitia {{channel}}. Hitilafu: {{reason}}.','Fungua Delivery Logs'),
('admin_delivery_failure','en','ZUNE notification delivery failed','Notification delivery failure','Message {{notification_id}} failed on {{channel}}. Error: {{reason}}.','Open delivery logs'),
('system_service_degraded','sw','Tahadhari ya huduma ya ZUNE','Huduma ya ZUNE inahitaji ukaguzi','Huduma {{service}} inaonyesha hali {{status}}. Maelezo: {{details}}.','Fungua Health Monitor'),
('system_service_degraded','en','ZUNE service health alert','A ZUNE service needs attention','Service {{service}} is reporting {{status}}. Details: {{details}}.','Open health monitor'),
('system_service_restored','sw','Huduma ya ZUNE imerejea kawaida','Huduma imerejea','Huduma {{service}} imerejea katika hali ya kawaida.','Angalia Health Monitor'),
('system_service_restored','en','ZUNE service restored','Service is back to normal','Service {{service}} has returned to normal operation.','View health monitor')
)
insert into public.notification_templates(type_id,channel,locale,version,subject,title,body,html_body,action_label,status)
select t.id,'email',s.locale,1,s.subject,s.title,s.body,null,s.action_label,'published'
from seed s join public.notification_types t on t.type_key=s.type_key
on conflict(type_id,channel,locale,version) do nothing;

commit;


-- Carry the domain event key into the outbox so each event can select its own
-- published bilingual email template rather than relying only on broad categories.
create or replace function private.zune_enqueue_email_from_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_type_id uuid;
  v_enabled boolean;
  v_channels text[];
  v_email_enabled boolean;
  v_locale text;
  v_payload jsonb;
begin
  select nt.id, nt.enabled, nt.allowed_channels
    into v_type_id, v_enabled, v_channels
    from public.notification_types nt
   where nt.type_key = new.type
   limit 1;

  if not found or not coalesce(v_enabled, false)
     or not ('email' = any(coalesce(v_channels, array[]::text[]))) then
    return new;
  end if;

  select coalesce(cs.enabled, false)
    into v_email_enabled
    from public.notification_channel_settings cs
   where cs.channel = 'email'
   limit 1;

  if not coalesce(v_email_enabled, false) then
    return new;
  end if;

  v_locale := coalesce(
    (select lower(nul.locale)
       from public.notification_user_locales nul
      where nul.user_id = new.user_id
      limit 1),
    'en'
  );

  v_payload := jsonb_build_object(
    'event_key', coalesce(new.data->>'event_key', new.data->>'template_key',
                          new.data->>'event_type', new.type),
    'title_sw', new.title_sw,
    'title_en', new.title_en,
    'body_sw', new.body_sw,
    'body_en', new.body_en,
    'action_url', new.action_url,
    'notification_id', new.id,
    'notification_type', new.type,
    'data', coalesce(new.data, '{}'::jsonb)
  );

  insert into public.notification_outbox
    (type_id, user_id, channel, locale, payload, status, dedupe_key)
  values
    (v_type_id, new.user_id, 'email', v_locale, v_payload, 'queued',
     'event-email:' || new.id::text)
  on conflict (dedupe_key) do nothing;

  return new;
end;
$function$;
