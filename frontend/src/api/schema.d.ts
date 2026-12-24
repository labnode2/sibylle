// Généré par `npm run gen:api` depuis l'OpenAPI du serveur. Ne pas modifier à la main.

export interface paths {
    "/api/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Health */
        get: operations["health_api_health_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/content": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Content */
        get: operations["get_content_api_content_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Login
         * @description To Keycloak's sign-in page (`signup`: its sign-up page; `password`: a new password to
         *     choose; `forgot`: its forgotten password page), or to the page that says it does not answer.
         */
        get: operations["login_api_auth_login_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/callback": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Callback
         * @description The way back from Keycloak: the browser that started this sign-in, within 10 minutes and
         *     once, gets a session and goes on to its page; anything else ends on `/connexion?erreur=…`,
         *     without a session.
         */
        get: operations["callback_api_auth_callback_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Logout
         * @description Closes the session, then its Keycloak session, or Keycloak would sign the browser in again
         *     at once. The first is committed before Keycloak is called: Keycloak then tells this server of
         *     that session's end (a back-channel logout), which must not wait behind this request. Keycloak
         *     not answering closes Sibylle's session all the same: its own ends after 30 minutes without
         *     use (research.md K7).
         */
        post: operations["logout_api_auth_logout_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/backchannel-logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Backchannel Logout
         * @description Keycloak tells of Keycloak sessions that ended elsewhere: signed out of another device by a
         *     new password, closed by an administrator, or by Sibylle's own sign-out (OpenID Connect
         *     Back-Channel Logout, research.md K8). Their Sibylle sessions end, WebSockets included. Called
         *     by Keycloak, not by browsers: the signed token is its proof, without X-Sibylle nor Origin.
         */
        post: operations["backchannel_logout_api_auth_backchannel_logout_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/verify-email/resend": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Resend Verification */
        post: operations["resend_verification_api_auth_verify_email_resend_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Me */
        get: operations["get_me_api_me_get"];
        put?: never;
        post?: never;
        /**
         * Delete Me
         * @description Deletes the account, in Keycloak too; Keycloak not answering deletes nothing (503).
         */
        delete: operations["delete_me_api_me_delete"];
        options?: never;
        head?: never;
        /** Update Me */
        patch: operations["update_me_api_me_patch"];
        trace?: never;
    };
    "/api/me/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Export My Data */
        get: operations["export_my_data_api_me_export_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/me/notification-prefs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Prefs */
        get: operations["get_prefs_api_me_notification_prefs_get"];
        /**
         * Put Prefs
         * @description Changes the switches given; the others stay as they are.
         */
        put: operations["put_prefs_api_me_notification_prefs_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/push/vapid-public-key": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Vapid Public Key */
        get: operations["vapid_public_key_api_push_vapid_public_key_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/me/push-subscriptions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Subscribe */
        post: operations["subscribe_api_me_push_subscriptions_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/me/push-subscriptions/{subscription_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Unsubscribe */
        delete: operations["unsubscribe_api_me_push_subscriptions__subscription_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create Org */
        post: operations["create_org_api_orgs_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Org */
        get: operations["get_org_api_orgs__org_id__get"];
        put?: never;
        post?: never;
        /**
         * Delete Org
         * @description A soft deletion, which `sibylle orgs restore` undoes.
         */
        delete: operations["delete_org_api_orgs__org_id__delete"];
        options?: never;
        head?: never;
        /** Update Org */
        patch: operations["update_org_api_orgs__org_id__patch"];
        trace?: never;
    };
    "/api/orgs/{org_id}/access-code": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Renew Access Code */
        post: operations["renew_access_code_api_orgs__org_id__access_code_post"];
        /** Disable Access Code */
        delete: operations["disable_access_code_api_orgs__org_id__access_code_delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/sections": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Sections */
        get: operations["list_sections_api_orgs__org_id__sections_get"];
        put?: never;
        /** Create Section */
        post: operations["create_section_api_orgs__org_id__sections_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/sections/{section_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Delete Section */
        delete: operations["delete_section_api_orgs__org_id__sections__section_id__delete"];
        options?: never;
        head?: never;
        /** Update Section */
        patch: operations["update_section_api_orgs__org_id__sections__section_id__patch"];
        trace?: never;
    };
    "/api/orgs/{org_id}/members": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Members */
        get: operations["list_members_api_orgs__org_id__members_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/members/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Leave
         * @description Leaving the newsroom; declared before `/{member_id}`, which would take « me » for an id.
         */
        delete: operations["leave_api_orgs__org_id__members_me_delete"];
        options?: never;
        head?: never;
        /** Update My Profile */
        patch: operations["update_my_profile_api_orgs__org_id__members_me_patch"];
        trace?: never;
    };
    "/api/orgs/{org_id}/members/me/ledger": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * My Ledger
         * @description The member's own statement: every movement of their laurels, newest first.
         */
        get: operations["my_ledger_api_orgs__org_id__members_me_ledger_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/members/{member_id}/role": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Change Role */
        patch: operations["change_role_api_orgs__org_id__members__member_id__role_patch"];
        trace?: never;
    };
    "/api/orgs/{org_id}/members/{member_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Press Card */
        get: operations["get_press_card_api_orgs__org_id__members__member_id__get"];
        put?: never;
        post?: never;
        /** Remove Member */
        delete: operations["remove_member_api_orgs__org_id__members__member_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/members/{member_id}/adjustments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Adjust Laurels */
        post: operations["adjust_laurels_api_orgs__org_id__members__member_id__adjustments_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/invitations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Invitations
         * @description Every invitation of the newsroom, newest first, revoked ones included.
         */
        get: operations["list_invitations_api_orgs__org_id__invitations_get"];
        put?: never;
        /** Create Invitation */
        post: operations["create_invitation_api_orgs__org_id__invitations_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/invitations/{invitation_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Revoke Invitation */
        delete: operations["revoke_invitation_api_orgs__org_id__invitations__invitation_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/join/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Preview Join */
        post: operations["preview_join_api_join_preview_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/join": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Join */
        post: operations["join_api_join_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/front-page": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Front Page */
        get: operations["get_front_page_api_orgs__org_id__front_page_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/pronos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Pronos */
        get: operations["list_pronos_api_orgs__org_id__pronos_get"];
        put?: never;
        /** Create Prono */
        post: operations["create_prono_api_orgs__org_id__pronos_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/pronos/{prono_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Prono */
        get: operations["get_prono_api_orgs__org_id__pronos__prono_id__get"];
        put?: never;
        post?: never;
        /**
         * Delete Prono
         * @description Deletes a cancelled prono from the lists (`409 invalid_state` in any other state).
         */
        delete: operations["delete_prono_api_orgs__org_id__pronos__prono_id__delete"];
        options?: never;
        head?: never;
        /** Edit Prono */
        patch: operations["edit_prono_api_orgs__org_id__pronos__prono_id__patch"];
        trace?: never;
    };
    "/api/orgs/{org_id}/pronos/{prono_id}/validate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Validate Proposal */
        post: operations["validate_proposal_api_orgs__org_id__pronos__prono_id__validate_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/pronos/{prono_id}/reject": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Reject Proposal */
        post: operations["reject_proposal_api_orgs__org_id__pronos__prono_id__reject_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/pronos/{prono_id}/reactions/{emoji}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Add Reaction */
        put: operations["add_reaction_api_orgs__org_id__pronos__prono_id__reactions__emoji__put"];
        post?: never;
        /** Remove Reaction */
        delete: operations["remove_reaction_api_orgs__org_id__pronos__prono_id__reactions__emoji__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/briefs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Briefs
         * @description The published briefs; for the writers, those scheduled (`state=scheduled`, the next one
         *     first) and their own drafts (`state=draft`, the last changed first).
         */
        get: operations["list_briefs_api_orgs__org_id__briefs_get"];
        put?: never;
        /** Create Brief */
        post: operations["create_brief_api_orgs__org_id__briefs_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/briefs/{brief_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Brief */
        get: operations["get_brief_api_orgs__org_id__briefs__brief_id__get"];
        put?: never;
        post?: never;
        /** Delete Brief */
        delete: operations["delete_brief_api_orgs__org_id__briefs__brief_id__delete"];
        options?: never;
        head?: never;
        /** Edit Brief */
        patch: operations["edit_brief_api_orgs__org_id__briefs__brief_id__patch"];
        trace?: never;
    };
    "/api/orgs/{org_id}/briefs/{brief_id}/reactions/{emoji}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Add Reaction */
        put: operations["add_reaction_api_orgs__org_id__briefs__brief_id__reactions__emoji__put"];
        post?: never;
        /** Remove Reaction */
        delete: operations["remove_reaction_api_orgs__org_id__briefs__brief_id__reactions__emoji__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/pronos/{prono_id}/messages": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Messages */
        get: operations["list_messages_api_orgs__org_id__pronos__prono_id__messages_get"];
        put?: never;
        /** Write Message */
        post: operations["write_message_api_orgs__org_id__pronos__prono_id__messages_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/pronos/{prono_id}/messages/{message_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Delete Message */
        delete: operations["delete_message_api_orgs__org_id__pronos__prono_id__messages__message_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/pronos/{prono_id}/messages/{message_id}/like": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Like Message */
        put: operations["like_message_api_orgs__org_id__pronos__prono_id__messages__message_id__like_put"];
        post?: never;
        /** Unlike Message */
        delete: operations["unlike_message_api_orgs__org_id__pronos__prono_id__messages__message_id__like_delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/pronos/{prono_id}/bets": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Place Bet */
        post: operations["place_bet_api_orgs__org_id__pronos__prono_id__bets_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/pronos/{prono_id}/close": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Close
         * @description Closes the bets now, before the planned closing: an open prono, not an open-ended date
         *     (`409 invalid_state` otherwise). Its closing becomes now, the planned one stays in its
         *     history, and its result can be designated at once.
         */
        post: operations["close_api_orgs__org_id__pronos__prono_id__close_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/pronos/{prono_id}/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Resolve */
        post: operations["resolve_api_orgs__org_id__pronos__prono_id__resolve_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/pronos/{prono_id}/correct": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Correct */
        post: operations["correct_api_orgs__org_id__pronos__prono_id__correct_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/pronos/{prono_id}/cancel-result": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cancel Result
         * @description Takes the result back: the payouts are reversed, the stakes stay in play and the prono
         *     waits for a new result.
         */
        post: operations["cancel_result_api_orgs__org_id__pronos__prono_id__cancel_result_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/pronos/{prono_id}/relaunch": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Relaunch */
        post: operations["relaunch_api_orgs__org_id__pronos__prono_id__relaunch_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/pronos/{prono_id}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cancel */
        post: operations["cancel_api_orgs__org_id__pronos__prono_id__cancel_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/pronos/{prono_id}/reports": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create Report */
        post: operations["create_report_api_orgs__org_id__pronos__prono_id__reports_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/reports": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Reports */
        get: operations["list_reports_api_orgs__org_id__reports_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/reports/{report_id}/handle": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Handle Report */
        post: operations["handle_report_api_orgs__org_id__reports__report_id__handle_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/leaderboard": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Leaderboard */
        get: operations["get_leaderboard_api_orgs__org_id__leaderboard_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/seasons/current": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Current Season */
        get: operations["current_season_api_orgs__org_id__seasons_current_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/catalog": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Catalog */
        get: operations["get_catalog_api_orgs__org_id__catalog_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/catalog/{item_id}/purchase": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Purchase */
        post: operations["purchase_api_orgs__org_id__catalog__item_id__purchase_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/secret-codes/redeem": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Redeem Secret Code */
        post: operations["redeem_secret_code_api_orgs__org_id__secret_codes_redeem_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/coins/weekly": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Weekly */
        get: operations["get_weekly_api_orgs__org_id__coins_weekly_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/coins/weekly/seen": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Weekly Seen */
        post: operations["weekly_seen_api_orgs__org_id__coins_weekly_seen_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/coins/season": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Season */
        get: operations["get_season_api_orgs__org_id__coins_season_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/coins/season/seen": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Season Seen */
        post: operations["season_seen_api_orgs__org_id__coins_season_seen_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/games": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Games */
        get: operations["get_games_api_orgs__org_id__games_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/games/runner/runs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Start Run */
        post: operations["start_run_api_orgs__org_id__games_runner_runs_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/games/runner/runs/{run_id}/finish": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Finish Run */
        post: operations["finish_run_api_orgs__org_id__games_runner_runs__run_id__finish_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/games/wordle": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Wordle */
        get: operations["get_wordle_api_orgs__org_id__games_wordle_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/games/wordle/guesses": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Wordle Guess */
        post: operations["wordle_guess_api_orgs__org_id__games_wordle_guesses_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/games/pixel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Pixel */
        get: operations["get_pixel_api_orgs__org_id__games_pixel_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/games/pixel/guesses": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Guess */
        post: operations["guess_api_orgs__org_id__games_pixel_guesses_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/games/pixel/museum": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Museum */
        get: operations["get_museum_api_orgs__org_id__games_pixel_museum_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/games/pixel/puzzles": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Queue */
        get: operations["get_queue_api_orgs__org_id__games_pixel_puzzles_get"];
        put?: never;
        /** Post Puzzle */
        post: operations["post_puzzle_api_orgs__org_id__games_pixel_puzzles_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/games/pixel/puzzles/{puzzle_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Edit Puzzle
         * @description Its author changes a drawing: any field while it waits, only the description in play.
         */
        patch: operations["edit_puzzle_api_orgs__org_id__games_pixel_puzzles__puzzle_id__patch"];
        trace?: never;
    };
    "/api/orgs/{org_id}/games/schedule": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Schedule */
        get: operations["get_schedule_api_orgs__org_id__games_schedule_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/games/schedule/default": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Put Ordinary Week */
        put: operations["put_ordinary_week_api_orgs__org_id__games_schedule_default_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/games/schedule/weeks/{week_start}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Put Week */
        put: operations["put_week_api_orgs__org_id__games_schedule_weeks__week_start__put"];
        post?: never;
        /** Delete Week */
        delete: operations["delete_week_api_orgs__org_id__games_schedule_weeks__week_start__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/games/wordle/level": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Put Wordle Level */
        put: operations["put_wordle_level_api_orgs__org_id__games_wordle_level_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/games/wheel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Wheel */
        get: operations["get_wheel_api_orgs__org_id__games_wheel_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/games/wheel/spins": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Spin Wheel */
        post: operations["spin_wheel_api_orgs__org_id__games_wheel_spins_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/games/wheel/force": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Wheel Force */
        get: operations["get_wheel_force_api_orgs__org_id__games_wheel_force_get"];
        /** Put Wheel Force */
        put: operations["put_wheel_force_api_orgs__org_id__games_wheel_force_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/public/cards/{token}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Public Card */
        get: operations["get_public_card_api_public_cards__token__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/uploads": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Upload Image */
        post: operations["upload_image_api_orgs__org_id__uploads_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/uploads/{upload_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Image */
        get: operations["get_image_api_orgs__org_id__uploads__upload_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/features": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Features */
        get: operations["get_features_api_features_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/notifications": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Notifications
         * @description The member's notifications in this newsroom, newest first, with how many are unread.
         */
        get: operations["list_notifications_api_orgs__org_id__notifications_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/notifications/unread": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Unread
         * @description The bubbles of the menus: per prono, the member's unread notifications that still lead to
         *     it (a new prono while it is open, a result, a tag…), the most recently notified first.
         */
        get: operations["unread_api_orgs__org_id__notifications_unread_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/notifications/read": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Read All
         * @description Marks the member's notifications here read: those about `prono_id` or `brief_id`, or all
         *     of them.
         */
        post: operations["read_all_api_orgs__org_id__notifications_read_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/notifications/{notification_id}/read": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Read One */
        post: operations["read_one_api_orgs__org_id__notifications__notification_id__read_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/briefs/{brief_id}/messages": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Brief Messages */
        get: operations["list_brief_messages_api_orgs__org_id__briefs__brief_id__messages_get"];
        put?: never;
        /** Write Brief Message */
        post: operations["write_brief_message_api_orgs__org_id__briefs__brief_id__messages_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/briefs/{brief_id}/messages/{message_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Delete Brief Message */
        delete: operations["delete_brief_message_api_orgs__org_id__briefs__brief_id__messages__message_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/orgs/{org_id}/briefs/{brief_id}/messages/{message_id}/like": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Like Brief Message */
        put: operations["like_brief_message_api_orgs__org_id__briefs__brief_id__messages__message_id__like_put"];
        post?: never;
        /** Unlike Brief Message */
        delete: operations["unlike_brief_message_api_orgs__org_id__briefs__brief_id__messages__message_id__like_delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** AccessCodeOut */
        AccessCodeOut: {
            /** Access Code */
            access_code: string;
        };
        /** AccountDeletion */
        AccountDeletion: {
            /**
             * Confirm
             * @constant
             */
            confirm: true;
        };
        /** AdjustmentIn */
        AdjustmentIn: {
            /** Amount */
            amount: number;
            /** Reason */
            reason: string;
        };
        /**
         * BetIn
         * @description The answer the prono's kind asks for, and the stake: at least 1 laurel (`422
         *     validation_error`, `fields.stake: too_low`) and at most the balance (`409
         *     insufficient_balance`).
         */
        BetIn: {
            /** Option Id */
            option_id?: string | null;
            /** Number Value */
            number_value?: number | string | null;
            /** Date Value */
            date_value?: string | null;
            /** Stake */
            stake: number;
        };
        /** BetOut */
        BetOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            member: components["schemas"]["MemberPublic"];
            /** Option Id */
            option_id: string | null;
            /** Number Value */
            number_value: string | null;
            /** Date Value */
            date_value: string | null;
            /** Answer */
            answer: string;
            /** Stake */
            stake: number;
            /** Rank */
            rank: number;
            /**
             * Placed At
             * Format: date-time
             */
            placed_at: string;
            /** Superseded */
            superseded: boolean;
            /**
             * Outcome
             * @enum {string}
             */
            outcome: "pending" | "won" | "lost" | "refunded";
            /** Payout */
            payout: number;
            /** In Coins */
            in_coins: boolean;
        };
        /** Body_backchannel_logout_api_auth_backchannel_logout_post */
        Body_backchannel_logout_api_auth_backchannel_logout_post: {
            /** Logout Token */
            logout_token: string;
        };
        /** Body_upload_image_api_orgs__org_id__uploads_post */
        Body_upload_image_api_orgs__org_id__uploads_post: {
            /** File */
            file: string;
        };
        /**
         * BriefDetail
         * @description A brief's page: its reactions too, as on a prono's (`PronoDetail`).
         */
        BriefDetail: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Title */
            title: string;
            /** Subtitle */
            subtitle: string | null;
            /** Description */
            description: string | null;
            /**
             * Layout
             * @enum {string}
             */
            layout: "top" | "side" | "cover";
            /** Image Id */
            image_id: string | null;
            /** Image Url */
            image_url: string | null;
            created_by: components["schemas"]["MemberPublic"];
            /**
             * State
             * @enum {string}
             */
            state: "draft" | "scheduled" | "published";
            /** Publish At */
            publish_at: string | null;
            /** Published At */
            published_at: string | null;
            /**
             * Updated At
             * Format: date-time
             */
            updated_at: string;
            /** Message Count */
            message_count: number;
            /** Can Edit */
            can_edit: boolean;
            /** Reactions */
            reactions: {
                [key: string]: number;
            };
            /** My Reactions */
            my_reactions: string[];
            /** Reactors */
            reactors: {
                [key: string]: string[];
            };
        };
        /** BriefIn */
        BriefIn: {
            /** Title */
            title: string;
            /** Subtitle */
            subtitle?: string | null;
            /** Description */
            description?: string | null;
            /** Image Id */
            image_id?: string | null;
            /**
             * Layout
             * @default top
             * @enum {string}
             */
            layout: "top" | "side" | "cover";
            /**
             * State
             * @default published
             * @enum {string}
             */
            state: "draft" | "scheduled" | "published";
            /** Publish At */
            publish_at?: string | null;
        };
        /** BriefList */
        BriefList: {
            /** Items */
            items: components["schemas"]["BriefOut"][];
            /** Next Cursor */
            next_cursor: string | null;
        };
        /** BriefOut */
        BriefOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Title */
            title: string;
            /** Subtitle */
            subtitle: string | null;
            /** Description */
            description: string | null;
            /**
             * Layout
             * @enum {string}
             */
            layout: "top" | "side" | "cover";
            /** Image Id */
            image_id: string | null;
            /** Image Url */
            image_url: string | null;
            created_by: components["schemas"]["MemberPublic"];
            /**
             * State
             * @enum {string}
             */
            state: "draft" | "scheduled" | "published";
            /** Publish At */
            publish_at: string | null;
            /** Published At */
            published_at: string | null;
            /**
             * Updated At
             * Format: date-time
             */
            updated_at: string;
            /** Message Count */
            message_count: number;
            /** Can Edit */
            can_edit: boolean;
        };
        /**
         * BriefPatch
         * @description Only what changes; null clears the subtitle, the text or the image. A published brief
         *     keeps its `state`.
         */
        BriefPatch: {
            /** Title */
            title?: string | null;
            /** Subtitle */
            subtitle?: string | null;
            /** Description */
            description?: string | null;
            /** Image Id */
            image_id?: string | null;
            /** Layout */
            layout?: ("top" | "side" | "cover") | null;
            /** State */
            state?: ("draft" | "scheduled" | "published") | null;
            /** Publish At */
            publish_at?: string | null;
        };
        /**
         * BucketOut
         * @description A value, or a range of values, of a number or date prono: `count` bets in force, their
         *     `stake_total` laurels and its `share_pct` % of the laurels staked, as for an answer.
         */
        BucketOut: {
            /** Label */
            label: string;
            /** Count */
            count: number;
            /** Stake Total */
            stake_total: number;
            /** Share Pct */
            share_pct: number;
        };
        /** CancelIn */
        CancelIn: {
            /** Reason */
            reason?: string | null;
        };
        /** CatalogEntry */
        CatalogEntry: {
            item: components["schemas"]["CatalogItemOut"];
            /** Price */
            price: number | null;
            /** Regular Price */
            regular_price?: number | null;
            /** Discount Pct */
            discount_pct?: number | null;
            /** Discount Until */
            discount_until?: string | null;
            /**
             * Coupon
             * @default false
             */
            coupon: boolean;
            /** Owned */
            owned: boolean;
        };
        /** CatalogItemOut */
        CatalogItemOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "ball" | "color" | "frame" | "animation";
            /** Key */
            key: string;
            /** Name Key */
            name_key: string;
            /** Price */
            price: number | null;
            /** Season */
            season: string | null;
            /** Data */
            data: {
                [key: string]: unknown;
            };
        };
        /** Content */
        Content: {
            /** Avatars */
            avatars: components["schemas"]["Template"][];
            /** Logos */
            logos: components["schemas"]["Template"][];
            /** Backgrounds */
            backgrounds: string[];
            /** Charter */
            charter: string;
        };
        /** EmailInvitationIn */
        EmailInvitationIn: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "email";
            /** Email */
            email: string;
            /**
             * Role
             * @default reader
             * @enum {string}
             */
            role: "reader" | "journalist" | "editor";
        };
        /**
         * Features
         * @description The features this machine shows (FEATURE_<NAME>, config.py): a hidden one is left out of
         *     the interface, and its routes answer 404.
         */
        Features: {
            /** Wheel */
            wheel: boolean;
        };
        /**
         * FrontBriefStory
         * @description A brief among the stories of la une.
         */
        FrontBriefStory: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "brief";
            /**
             * Published At
             * Format: date-time
             */
            published_at: string;
            brief: components["schemas"]["BriefOut"];
        };
        /**
         * FrontPage
         * @description La une, its blocks in the spec's order.
         */
        FrontPage: {
            /** Headline */
            headline: (components["schemas"]["FrontPronoStory"] | components["schemas"]["FrontBriefStory"]) | null;
            /** Stories */
            stories: (components["schemas"]["FrontPronoStory"] | components["schemas"]["FrontBriefStory"])[];
            /** Open Count */
            open_count: number;
            /** To Designate */
            to_designate: components["schemas"]["PronoSummary"][] | null;
            /** Latest Results */
            latest_results: components["schemas"]["LatestResult"][];
            /** Leaderboard Top */
            leaderboard_top: components["schemas"]["LeaderboardRow"][];
            /** Leaderboard Period */
            leaderboard_period: string;
            /** Editor Note */
            editor_note: string | null;
        };
        /**
         * FrontProno
         * @description A prono of la une, with the split of the answers its gauge draws.
         */
        FrontProno: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Number */
            number: number;
            /**
             * Kind
             * @enum {string}
             */
            kind: "choice" | "yes_no" | "number" | "date" | "member";
            /** Question */
            question: string;
            section: components["schemas"]["SectionOut"];
            /**
             * State
             * @enum {string}
             */
            state: "proposed" | "rejected" | "scheduled" | "open" | "closed" | "resolved" | "cancelled";
            /** Base Gain */
            base_gain: number;
            /** Opens At */
            opens_at: string | null;
            /** Closes At */
            closes_at: string | null;
            /** Open Ended */
            open_ended: boolean;
            /** Result Expected At */
            result_expected_at: string | null;
            /** Number Unit */
            number_unit: string | null;
            /** Link Url */
            link_url: string | null;
            /** Image Url */
            image_url: string | null;
            /** Bet Count */
            bet_count: number;
            /** Pot */
            pot: number;
            /** Relaunch Count */
            relaunch_count: number;
            /** Message Count */
            message_count: number;
            created_by: components["schemas"]["MemberPublic"];
            /** Past Season */
            past_season: boolean;
            /** Options */
            options: components["schemas"]["OptionOut"][];
            /** Distribution */
            distribution: components["schemas"]["BucketOut"][];
        };
        /**
         * FrontPronoStory
         * @description An open prono among the stories of la une.
         */
        FrontPronoStory: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "prono";
            /**
             * Published At
             * Format: date-time
             */
            published_at: string;
            prono: components["schemas"]["FrontProno"];
        };
        /**
         * GameSchedule
         * @description `default`: the games of an ordinary week, from next week on. `weeks`: the current week and
         *     the three after it; `planned` when a week has games of its own. `wordle_level`: the level of
         *     the newsroom's words of the day, a change counting from tomorrow's word.
         */
        GameSchedule: {
            /** Default */
            default: ("runner" | "pixel")[];
            /** Weeks */
            weeks: components["schemas"]["GameWeekOut"][];
            /**
             * Wordle Level
             * @enum {integer}
             */
            wordle_level: 1 | 2 | 3;
        };
        /** GameWeekOut */
        GameWeekOut: {
            /**
             * Week Start
             * Format: date
             */
            week_start: string;
            /** Games */
            games: ("runner" | "pixel")[];
            /** Planned */
            planned: boolean;
        };
        /**
         * Games
         * @description The current week's games (`scheduled`), and each one's state: `runner` is null when the
         *     race is not on; out of the week's games, `pixel` is only the last drawing once finished.
         *     Wordle is there every day, and so is la roue de la fortune, null while FEATURE_WHEEL hides
         *     it.
         */
        Games: {
            /** Scheduled */
            scheduled: ("runner" | "pixel")[];
            runner: components["schemas"]["RunnerStatus"] | null;
            pixel: components["schemas"]["PixelStatus"] | null;
            wordle: components["schemas"]["WordleStatus"];
            wheel: components["schemas"]["WheelSummary"] | null;
        };
        /**
         * GamesIn
         * @description Games for a week; their order and repeats do not matter.
         */
        GamesIn: {
            /** Games */
            games: ("runner" | "pixel")[];
        };
        /** HTTPValidationError */
        HTTPValidationError: {
            /** Detail */
            detail?: components["schemas"]["ValidationError"][];
        };
        /** HandleIn */
        HandleIn: {
            /**
             * State
             * @enum {string}
             */
            state: "resolved" | "dismissed";
            /** Note */
            note?: string | null;
        };
        /** Health */
        Health: {
            /**
             * Status
             * @enum {string}
             */
            status: "ok" | "error";
            /**
             * Db
             * @enum {string}
             */
            db: "ok" | "error";
        };
        /** InvitationCreated */
        InvitationCreated: {
            invitation: components["schemas"]["InvitationOut"];
            /** Url */
            url: string | null;
        };
        /** InvitationOut */
        InvitationOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "link" | "email";
            /** Email */
            email: string | null;
            /**
             * Role
             * @enum {string}
             */
            role: "reader" | "journalist" | "editor";
            /** Max Uses */
            max_uses: number;
            /** Use Count */
            use_count: number;
            /** Places Left */
            places_left: number;
            /**
             * Expires At
             * Format: date-time
             */
            expires_at: string;
            /** Revoked At */
            revoked_at: string | null;
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
        };
        /** JoinIn */
        JoinIn: {
            /** Token */
            token?: string | null;
            /** Code */
            code?: string | null;
            /** Pseudo */
            pseudo: string;
            avatar: components["schemas"]["PixelImage"];
            /**
             * Charter Accepted
             * @constant
             */
            charter_accepted: true;
        };
        /** JoinPreview */
        JoinPreview: {
            org: components["schemas"]["OrgCard"];
            /** Member Count */
            member_count: number;
            /** Places Left */
            places_left: number | null;
            /** Invited By Pseudo */
            invited_by_pseudo: string | null;
            /**
             * Role
             * @enum {string}
             */
            role: "reader" | "journalist" | "editor";
            /** Charter */
            charter: string;
            /** Already Member */
            already_member: boolean;
        };
        /** JoinSource */
        JoinSource: {
            /** Token */
            token?: string | null;
            /** Code */
            code?: string | null;
        };
        /** Joined */
        Joined: {
            org: components["schemas"]["OrgCard"];
            membership: components["schemas"]["MemberSelf"];
        };
        /** LatestResult */
        LatestResult: {
            prono: components["schemas"]["PronoSummary"];
            /** Result */
            result: string | null;
            /** Resolved At */
            resolved_at: string | null;
            /** My Outcome */
            my_outcome: ("pending" | "won" | "lost" | "refunded") | null;
            /** My Payout */
            my_payout: number | null;
            /** My In Coins */
            my_in_coins: boolean | null;
        };
        /** Leaderboard */
        Leaderboard: {
            /** Period Label */
            period_label: string;
            /** Rows */
            rows: components["schemas"]["LeaderboardRow"][];
        };
        /** LeaderboardRow */
        LeaderboardRow: {
            /** Rank */
            rank: number;
            member: components["schemas"]["MemberPublic"];
            /** Value */
            value: number;
            /** Is Me */
            is_me: boolean;
            /** Streak */
            streak: number;
        };
        /** LedgerEntryOut */
        LedgerEntryOut: {
            /** Id */
            id: number;
            /** Kind */
            kind: string;
            /** Amount */
            amount: number;
            /** Score Delta */
            score_delta: number;
            /** Reason */
            reason: string | null;
            prono: components["schemas"]["PronoRef"] | null;
            /** Settlement Kind */
            settlement_kind: string | null;
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
        };
        /** LedgerPage */
        LedgerPage: {
            /** Items */
            items: components["schemas"]["LedgerEntryOut"][];
            /** Next Cursor */
            next_cursor: string | null;
        };
        /** LinkInvitationIn */
        LinkInvitationIn: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "link";
            /** Max Uses */
            max_uses: number;
            /**
             * Expires At
             * Format: date-time
             */
            expires_at: string;
            /**
             * Role
             * @default reader
             * @enum {string}
             */
            role: "reader" | "journalist" | "editor";
        };
        /** Me */
        Me: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Email */
            email: string;
            /** First Name */
            first_name: string;
            /** Last Name */
            last_name: string;
            /** Email Verified */
            email_verified: boolean;
            /**
             * Theme
             * @enum {string}
             */
            theme: "auto" | "light" | "dark";
            /** Reduce Motion */
            reduce_motion: boolean;
            /** Locale */
            locale: string;
            /** Welcomed */
            welcomed: boolean;
            /** Memberships */
            memberships: components["schemas"]["MembershipEntry"][];
        };
        /**
         * MePatch
         * @description The account's own settings. Names and e-mail change in Keycloak, which Sibylle copies at
         *     each sign-in (specs/002-keycloak-auth/contracts/auth.md).
         */
        MePatch: {
            /** Theme */
            theme?: ("auto" | "light" | "dark") | null;
            /** Reduce Motion */
            reduce_motion?: boolean | null;
            /** Locale */
            locale?: "fr" | null;
            /** Welcomed */
            welcomed?: true | null;
        };
        /**
         * MemberListed
         * @description A member in the newsroom's list, with their chain of wins under way (US13) and their green
         *     laurels, which their press card shows too (the editor adjusts them from this list).
         */
        MemberListed: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Pseudo */
            pseudo: string;
            avatar: components["schemas"]["PixelImage"];
            /** Frame */
            frame?: string | null;
            /** Animation */
            animation?: string | null;
            /**
             * Role
             * @enum {string}
             */
            role: "reader" | "journalist" | "editor";
            /**
             * Joined At
             * Format: date-time
             */
            joined_at: string;
            /** Streak */
            streak: number;
            /** Balance */
            balance: number;
        };
        /** MemberPatch */
        MemberPatch: {
            /** Pseudo */
            pseudo?: string | null;
            avatar?: components["schemas"]["PixelImage"] | null;
            /** Avatar Frame Item Id */
            avatar_frame_item_id?: string | null;
            /** Avatar Animation Item Id */
            avatar_animation_item_id?: string | null;
            /** Showcase */
            showcase?: components["schemas"]["ShowcaseRef"][] | null;
            /** Card Public */
            card_public?: boolean | null;
        };
        /** MemberPublic */
        MemberPublic: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Pseudo */
            pseudo: string;
            avatar: components["schemas"]["PixelImage"];
            /** Frame */
            frame?: string | null;
            /** Animation */
            animation?: string | null;
            /**
             * Role
             * @enum {string}
             */
            role: "reader" | "journalist" | "editor";
            /**
             * Joined At
             * Format: date-time
             */
            joined_at: string;
        };
        /** MemberSelf */
        MemberSelf: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Pseudo */
            pseudo: string;
            avatar: components["schemas"]["PixelImage"];
            /** Frame */
            frame?: string | null;
            /** Animation */
            animation?: string | null;
            /**
             * Role
             * @enum {string}
             */
            role: "reader" | "journalist" | "editor";
            /**
             * Joined At
             * Format: date-time
             */
            joined_at: string;
            /** Balance */
            balance: number;
            /** Gold */
            gold: number;
            /** Season Score */
            season_score: number;
            /** Coins */
            coins: number;
            /**
             * Unlocked Colors
             * @default []
             */
            unlocked_colors: number[];
            /**
             * Card Public
             * @default false
             */
            card_public: boolean;
            /** Card Token */
            card_token?: string | null;
        };
        /** MembershipEntry */
        MembershipEntry: {
            org: components["schemas"]["OrgCard"];
            membership: components["schemas"]["MemberSelf"];
            /**
             * Waiting
             * @default 0
             */
            waiting: number;
            /**
             * Sole Editor
             * @default false
             */
            sole_editor: boolean;
        };
        /** Mention */
        Mention: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Pseudo */
            pseudo: string;
        };
        /** MessageIn */
        MessageIn: {
            /** Body */
            body: string;
            /**
             * Mentions
             * @default []
             */
            mentions: string[];
        };
        /** MessageOut */
        MessageOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            author: components["schemas"]["MemberPublic"];
            /** Body */
            body: string;
            /** Mentions */
            mentions: components["schemas"]["Mention"][];
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Likes */
            likes: number;
            /** Liked */
            liked: boolean;
            /** Likers */
            likers: string[];
            /** Can Delete */
            can_delete: boolean;
        };
        /** MessagePage */
        MessagePage: {
            /** Items */
            items: components["schemas"]["MessageOut"][];
            /** Has More */
            has_more: boolean;
        };
        /**
         * Metric
         * @enum {string}
         */
        Metric: "laurels" | "wins";
        /** NotificationList */
        NotificationList: {
            /** Unread */
            unread: number;
            /** Items */
            items: components["schemas"]["NotificationOut"][];
        };
        /**
         * NotificationOut
         * @description A notification of the member: what happened, on which prono (or, for a message in its
         *     discussion, which brief), and whether it was read.
         */
        NotificationOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Type
             * @enum {string}
             */
            type: "new_prono" | "closing_soon" | "result" | "designation_reminder" | "report" | "mention" | "discussion" | "wordle_reminder" | "new_brief";
            /** Prono Id */
            prono_id: string | null;
            /** Brief Id */
            brief_id?: string | null;
            /** Question */
            question: string;
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Read At */
            read_at: string | null;
        };
        /** NotificationPrefItem */
        NotificationPrefItem: {
            /**
             * Type
             * @enum {string}
             */
            type: "new_prono" | "closing_soon" | "result" | "designation_reminder" | "report" | "mention" | "discussion" | "wordle_reminder" | "new_brief";
            /**
             * Channel
             * @enum {string}
             */
            channel: "push" | "email";
            /** Enabled */
            enabled: boolean;
        };
        /** NotificationReadIn */
        NotificationReadIn: {
            /** Prono Id */
            prono_id?: string | null;
            /** Brief Id */
            brief_id?: string | null;
        };
        /**
         * OptionOut
         * @description An answer of a choice, yes/no or member prono: `count` bets in force chose it, staking
         *     `stake_total` laurels, which are `share_pct` % of the laurels staked on those bets (rounded;
         *     0 while nothing is staked). On a member prono, `member` is the person it names and `label`
         *     their pseudo.
         */
        OptionOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Label */
            label: string;
            member?: components["schemas"]["MemberPublic"] | null;
            /** Is Correct */
            is_correct: boolean | null;
            /** Count */
            count: number;
            /** Stake Total */
            stake_total: number;
            /** Share Pct */
            share_pct: number;
        };
        /** Org */
        Org: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Title */
            title: string;
            logo: components["schemas"]["PixelImage"];
            /** Background Key */
            background_key: string;
            /** Starting Balance */
            starting_balance: number;
            /** Max Base Gain */
            max_base_gain: number;
            /** Early Bird Pct */
            early_bird_pct: number;
            /** Early Bird Count */
            early_bird_count: number;
            /** Editor Note */
            editor_note: string | null;
            /** Charter */
            charter: string;
            /** Access Code */
            access_code: string | null;
            /** Member Count */
            member_count: number;
            /** Edition Number */
            edition_number: number;
            my_membership: components["schemas"]["MemberSelf"];
        };
        /** OrgCard */
        OrgCard: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Title */
            title: string;
            logo: components["schemas"]["PixelImage"];
            /** Background Key */
            background_key: string;
        };
        /** OrgCreated */
        OrgCreated: {
            org: components["schemas"]["Org"];
            membership: components["schemas"]["MemberSelf"];
        };
        /** OrgIn */
        OrgIn: {
            /** Title */
            title: string;
            /** Background Key */
            background_key: string;
            logo?: components["schemas"]["PixelImage"] | null;
            /** Pseudo */
            pseudo: string;
            avatar: components["schemas"]["PixelImage"];
        };
        /** OrgPatch */
        OrgPatch: {
            /** Title */
            title?: string | null;
            logo?: components["schemas"]["PixelImage"] | null;
            /** Background Key */
            background_key?: string | null;
            /** Starting Balance */
            starting_balance?: number | null;
            /** Max Base Gain */
            max_base_gain?: number | null;
            /** Early Bird Pct */
            early_bird_pct?: number | null;
            /** Early Bird Count */
            early_bird_count?: number | null;
            /** Editor Note */
            editor_note?: string | null;
            /** Charter */
            charter?: string | null;
        };
        /** OwnedItemOut */
        OwnedItemOut: {
            item: components["schemas"]["CatalogItemOut"];
            /**
             * Source
             * @enum {string}
             */
            source: "purchase" | "secret_code" | "wheel";
            /**
             * Acquired At
             * Format: date-time
             */
            acquired_at: string;
        };
        /**
         * Period
         * @enum {string}
         */
        Period: "month" | "season" | "all_time";
        /** PixelFindOut */
        PixelFindOut: {
            member: components["schemas"]["MemberPublic"];
            /** Rank */
            rank: number;
        };
        /** PixelGuessIn */
        PixelGuessIn: {
            /** Word */
            word: string;
        };
        /** PixelGuessOut */
        PixelGuessOut: {
            /** Correct */
            correct: boolean;
            /** Rank */
            rank: number | null;
            /** Laurels */
            laurels: number | null;
            /** Guesses Left Today */
            guesses_left_today: number;
        };
        /** PixelImage */
        PixelImage: {
            /**
             * Size
             * @enum {integer}
             */
            size: 16 | 32;
            /**
             * Palette
             * @constant
             */
            palette: "base-v1";
            /** Pixels */
            pixels: string;
        };
        /**
         * PixelMuseumItem
         * @description A drawing of the museum: a game over, whole, with its main word, its author's description,
         *     its author and how many found it.
         */
        PixelMuseumItem: {
            /**
             * Puzzle Id
             * Format: uuid
             */
            puzzle_id: string;
            /**
             * Size
             * @enum {integer}
             */
            size: 16 | 32;
            drawing: components["schemas"]["PixelImage"];
            /** Word */
            word: string;
            /** Description */
            description: string | null;
            author: components["schemas"]["MemberPublic"];
            /**
             * Finished At
             * Format: date-time
             */
            finished_at: string;
            /** Found Count */
            found_count: number;
        };
        /** PixelPuzzleIn */
        PixelPuzzleIn: {
            drawing: components["schemas"]["PixelImage"];
            /** Word */
            word: string;
            /** Other Words */
            other_words?: string[];
            /** Description */
            description?: string | null;
        };
        /**
         * PixelPuzzlePatch
         * @description What its author changes in a drawing, the fields left out staying as they are: any of
         *     them while it waits, only the description once in play (`edit_puzzle`).
         */
        PixelPuzzlePatch: {
            drawing?: components["schemas"]["PixelImage"] | null;
            /** Word */
            word?: string | null;
            /** Other Words */
            other_words?: string[] | null;
            /** Description */
            description?: string | null;
        };
        /**
         * PixelQueueItem
         * @description A drawing to come or in play, with its author; its word, drawing and description only for
         *     them, so that the drawings to come stay a surprise.
         */
        PixelQueueItem: {
            /**
             * Puzzle Id
             * Format: uuid
             */
            puzzle_id: string;
            /**
             * State
             * @enum {string}
             */
            state: "active" | "queued";
            /**
             * Size
             * @enum {integer}
             */
            size: 16 | 32;
            author: components["schemas"]["MemberPublic"];
            /** Letters */
            letters: number;
            /** Spaces */
            spaces: number;
            /** Hyphens */
            hyphens: number;
            /** Apostrophes */
            apostrophes: number;
            /** Mine */
            mine: boolean;
            /** Word */
            word: string | null;
            /** Words */
            words: string[] | null;
            drawing: components["schemas"]["PixelImage"] | null;
            /** Description */
            description: string | null;
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
        };
        /**
         * PixelStatus
         * @description `revealed`: the drawing in base64, one byte per pixel, 255 for a pixel not shown yet; the
         *     whole drawing and `word` once the member found it, drew it, or the game ended. Its author and
         *     their description are no secret, even in play.
         */
        PixelStatus: {
            /**
             * Puzzle Id
             * Format: uuid
             */
            puzzle_id: string;
            /**
             * Size
             * @enum {integer}
             */
            size: 16 | 32;
            author: components["schemas"]["MemberPublic"];
            /** Description */
            description: string | null;
            /** Revealed */
            revealed: string;
            /** Revealed Count */
            revealed_count: number;
            /** Masked */
            masked: string | null;
            /** Letters */
            letters: number;
            /** Spaces */
            spaces: number;
            /** Hyphens */
            hyphens: number;
            /** Apostrophes */
            apostrophes: number;
            /** Guesses Left Today */
            guesses_left_today: number;
            /** Finds */
            finds: components["schemas"]["PixelFindOut"][];
            /** Found By Me */
            found_by_me: boolean;
            /** Mine */
            mine: boolean;
            /**
             * State
             * @enum {string}
             */
            state: "active" | "finished";
            /** Word */
            word: string | null;
            /** Words */
            words: string[] | null;
            /** Ends At */
            ends_at: string | null;
            /** Reveal Anchor At */
            reveal_anchor_at: string | null;
            /** Reveal Anchor Count */
            reveal_anchor_count: number | null;
            /** Rushed */
            rushed: boolean;
            /** Gain Now */
            gain_now: number | null;
            /** Author Earned */
            author_earned: number | null;
            /** Next Start At */
            next_start_at: string | null;
        };
        /**
         * PressCard
         * @description A member's press card, as every member of the newsroom sees it.
         */
        PressCard: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Pseudo */
            pseudo: string;
            avatar: components["schemas"]["PixelImage"];
            /** Frame */
            frame?: string | null;
            /** Animation */
            animation?: string | null;
            /**
             * Role
             * @enum {string}
             */
            role: "reader" | "journalist" | "editor";
            /**
             * Joined At
             * Format: date-time
             */
            joined_at: string;
            /** Card Number */
            card_number: string;
            stats: components["schemas"]["PressStats"];
            /** Trophies */
            trophies: components["schemas"]["TrophyOut"][];
            /**
             * Plaques
             * @default []
             */
            plaques: components["schemas"]["WheelPlaque"][];
            /** Collection */
            collection: components["schemas"]["OwnedItemOut"][];
            /** Showcase */
            showcase: components["schemas"]["ShowcaseOut"][];
        };
        /** PressStats */
        PressStats: {
            /** Laurels */
            laurels: number;
            /** Pronos Played */
            pronos_played: number;
            /** Settled */
            settled: number;
            /** Wins */
            wins: number;
            /** Success Rate */
            success_rate: number | null;
            /** Streak */
            streak: number;
            /** Best Streak */
            best_streak: number;
        };
        /** PronoDetail */
        PronoDetail: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Number */
            number: number;
            /**
             * Kind
             * @enum {string}
             */
            kind: "choice" | "yes_no" | "number" | "date" | "member";
            /** Question */
            question: string;
            section: components["schemas"]["SectionOut"];
            /**
             * State
             * @enum {string}
             */
            state: "proposed" | "rejected" | "scheduled" | "open" | "closed" | "resolved" | "cancelled";
            /** Base Gain */
            base_gain: number;
            /** Opens At */
            opens_at: string | null;
            /** Closes At */
            closes_at: string | null;
            /** Open Ended */
            open_ended: boolean;
            /** Result Expected At */
            result_expected_at: string | null;
            /** Number Unit */
            number_unit: string | null;
            /** Link Url */
            link_url: string | null;
            /** Image Url */
            image_url: string | null;
            /** Bet Count */
            bet_count: number;
            /** Pot */
            pot: number;
            /** Relaunch Count */
            relaunch_count: number;
            /** Message Count */
            message_count: number;
            created_by: components["schemas"]["MemberPublic"];
            /** Past Season */
            past_season: boolean;
            /** Description */
            description: string | null;
            /** Image Id */
            image_id: string | null;
            /** Options */
            options: components["schemas"]["OptionOut"][];
            /** Distribution */
            distribution: components["schemas"]["BucketOut"][];
            /** Bets */
            bets: components["schemas"]["BetOut"][];
            my_bet: components["schemas"]["BetOut"] | null;
            /** Can Rebet */
            can_rebet: boolean;
            /** Rebet From */
            rebet_from?: string | null;
            /** Can Edit */
            can_edit: boolean;
            /** Can Delete */
            can_delete: boolean;
            /** Locked Fields */
            locked_fields: ("kind" | "options" | "open_ended" | "base_gain" | "number_unit" | "opens_at" | "closes_at")[];
            /** Reactions */
            reactions: {
                [key: string]: number;
            };
            /** My Reactions */
            my_reactions: string[];
            /** Reactors */
            reactors: {
                [key: string]: string[];
            };
            /** Rejected Reason */
            rejected_reason?: string | null;
            /**
             * My Reports
             * @default []
             */
            my_reports: components["schemas"]["ReportOut"][];
            /** Events */
            events: components["schemas"]["PronoEventOut"][];
            special_edition?: components["schemas"]["SpecialEditionOut"] | null;
        };
        /**
         * PronoEventOut
         * @description A step in the history of a prono. An edit's `data` lists what changed:
         *     `{"changes": [{"field", "before", "after"}]}` (data-model.md, prono_events).
         */
        PronoEventOut: {
            /** Kind */
            kind: string;
            /**
             * At
             * Format: date-time
             */
            at: string;
            /** Data */
            data: {
                [key: string]: unknown;
            };
            by: components["schemas"]["MemberPublic"] | null;
        };
        /** PronoIn */
        PronoIn: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "choice" | "yes_no" | "number" | "date" | "member";
            /** Question */
            question: string;
            /** Description */
            description?: string | null;
            /**
             * Section Id
             * Format: uuid
             */
            section_id: string;
            /** Options */
            options?: string[];
            /** Member Ids */
            member_ids?: string[];
            /** Base Gain */
            base_gain: number;
            /** Link Url */
            link_url?: string | null;
            /** Image Id */
            image_id?: string | null;
            /** Opens At */
            opens_at?: string | null;
            /** Closes At */
            closes_at?: string | null;
            /**
             * Open Ended
             * @default false
             */
            open_ended: boolean;
            /** Result Expected At */
            result_expected_at?: string | null;
            /** Number Unit */
            number_unit?: string | null;
        };
        /** PronoList */
        PronoList: {
            /** Items */
            items: components["schemas"]["PronoListItem"][];
            /** Next Cursor */
            next_cursor: string | null;
        };
        /** PronoListItem */
        PronoListItem: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Number */
            number: number;
            /**
             * Kind
             * @enum {string}
             */
            kind: "choice" | "yes_no" | "number" | "date" | "member";
            /** Question */
            question: string;
            section: components["schemas"]["SectionOut"];
            /**
             * State
             * @enum {string}
             */
            state: "proposed" | "rejected" | "scheduled" | "open" | "closed" | "resolved" | "cancelled";
            /** Base Gain */
            base_gain: number;
            /** Opens At */
            opens_at: string | null;
            /** Closes At */
            closes_at: string | null;
            /** Open Ended */
            open_ended: boolean;
            /** Result Expected At */
            result_expected_at: string | null;
            /** Number Unit */
            number_unit: string | null;
            /** Link Url */
            link_url: string | null;
            /** Image Url */
            image_url: string | null;
            /** Bet Count */
            bet_count: number;
            /** Pot */
            pot: number;
            /** Relaunch Count */
            relaunch_count: number;
            /** Message Count */
            message_count: number;
            created_by: components["schemas"]["MemberPublic"];
            /** Past Season */
            past_season: boolean;
            /** Pot In Coins */
            pot_in_coins: boolean;
        };
        /** PronoPatch */
        PronoPatch: {
            /** Kind */
            kind?: ("choice" | "yes_no" | "number" | "date" | "member") | null;
            /** Question */
            question?: string | null;
            /** Description */
            description?: string | null;
            /** Section Id */
            section_id?: string | null;
            /** Options */
            options?: string[] | null;
            /** Member Ids */
            member_ids?: string[] | null;
            /** Base Gain */
            base_gain?: number | null;
            /** Link Url */
            link_url?: string | null;
            /** Image Id */
            image_id?: string | null;
            /** Opens At */
            opens_at?: string | null;
            /** Closes At */
            closes_at?: string | null;
            /** Open Ended */
            open_ended?: boolean | null;
            /** Result Expected At */
            result_expected_at?: string | null;
            /** Number Unit */
            number_unit?: string | null;
        };
        /** PronoRef */
        PronoRef: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Question */
            question: string;
            /** Deleted */
            deleted: boolean;
        };
        /** PronoSummary */
        PronoSummary: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Number */
            number: number;
            /**
             * Kind
             * @enum {string}
             */
            kind: "choice" | "yes_no" | "number" | "date" | "member";
            /** Question */
            question: string;
            section: components["schemas"]["SectionOut"];
            /**
             * State
             * @enum {string}
             */
            state: "proposed" | "rejected" | "scheduled" | "open" | "closed" | "resolved" | "cancelled";
            /** Base Gain */
            base_gain: number;
            /** Opens At */
            opens_at: string | null;
            /** Closes At */
            closes_at: string | null;
            /** Open Ended */
            open_ended: boolean;
            /** Result Expected At */
            result_expected_at: string | null;
            /** Number Unit */
            number_unit: string | null;
            /** Link Url */
            link_url: string | null;
            /** Image Url */
            image_url: string | null;
            /** Bet Count */
            bet_count: number;
            /** Pot */
            pot: number;
            /** Relaunch Count */
            relaunch_count: number;
            /** Message Count */
            message_count: number;
            created_by: components["schemas"]["MemberPublic"];
            /** Past Season */
            past_season: boolean;
        };
        /**
         * PublicCard
         * @description A press card its member made public (US15), for anyone, without an account: the card
         *     itself and its figures. Neither the member's id, nor their statement, bets or messages.
         */
        PublicCard: {
            newsroom: components["schemas"]["PublicNewsroom"];
            /** Pseudo */
            pseudo: string;
            avatar: components["schemas"]["PixelImage"];
            /** Frame */
            frame: string | null;
            /** Animation */
            animation?: string | null;
            /**
             * Role
             * @enum {string}
             */
            role: "reader" | "journalist" | "editor";
            /**
             * Joined At
             * Format: date-time
             */
            joined_at: string;
            /** Card Number */
            card_number: string;
            stats: components["schemas"]["PressStats"];
            /** Showcase */
            showcase: components["schemas"]["ShowcaseOut"][];
        };
        /** PublicNewsroom */
        PublicNewsroom: {
            /** Title */
            title: string;
            logo: components["schemas"]["PixelImage"];
        };
        /** PurchaseIn */
        PurchaseIn: {
            /** Price */
            price?: number | null;
        };
        /** PurchaseOut */
        PurchaseOut: {
            owned_item: components["schemas"]["OwnedItemOut"];
            /** Coins */
            coins: number;
        };
        /** PushKeys */
        PushKeys: {
            /** P256Dh */
            p256dh: string;
            /** Auth */
            auth: string;
        };
        /**
         * PushSubscriptionIn
         * @description What `PushSubscription.toJSON()` gives in the browser.
         */
        PushSubscriptionIn: {
            /** Endpoint */
            endpoint: string;
            keys: components["schemas"]["PushKeys"];
        };
        /** PushSubscriptionOut */
        PushSubscriptionOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
        };
        /** RedeemIn */
        RedeemIn: {
            /** Code */
            code: string;
        };
        /** RedeemOut */
        RedeemOut: {
            item: components["schemas"]["CatalogItemOut"];
        };
        /** RejectIn */
        RejectIn: {
            /** Reason */
            reason?: string | null;
        };
        /** RelaunchIn */
        RelaunchIn: {
            /**
             * Closes At
             * Format: date-time
             */
            closes_at: string;
            /** Result Expected At */
            result_expected_at?: string | null;
            /** Reason */
            reason?: string | null;
        };
        /**
         * ReportDetail
         * @description A report as the editor sees it, with its prono and its author.
         */
        ReportDetail: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Prono Id
             * Format: uuid
             */
            prono_id: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "result_error" | "content";
            /** Message */
            message: string | null;
            /**
             * State
             * @enum {string}
             */
            state: "open" | "resolved" | "dismissed";
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Handled At */
            handled_at?: string | null;
            /** Resolution Note */
            resolution_note?: string | null;
            prono: components["schemas"]["PronoRef"];
            reporter: components["schemas"]["MemberPublic"];
        };
        /** ReportIn */
        ReportIn: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "result_error" | "content";
            /** Message */
            message?: string | null;
        };
        /** ReportOut */
        ReportOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Prono Id
             * Format: uuid
             */
            prono_id: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "result_error" | "content";
            /** Message */
            message: string | null;
            /**
             * State
             * @enum {string}
             */
            state: "open" | "resolved" | "dismissed";
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Handled At */
            handled_at?: string | null;
            /** Resolution Note */
            resolution_note?: string | null;
        };
        /**
         * ResultIn
         * @description The correct options of a choice, yes/no or member prono, or the real number or date.
         */
        ResultIn: {
            /** Correct Option Ids */
            correct_option_ids?: string[] | null;
            /** Result Number */
            result_number?: number | string | null;
            /** Result Date */
            result_date?: string | null;
        };
        /** RoleIn */
        RoleIn: {
            /**
             * Role
             * @enum {string}
             */
            role: "reader" | "journalist" | "editor";
        };
        /** RunFinishIn */
        RunFinishIn: {
            /** Score */
            score: number;
            /** Duration Ms */
            duration_ms: number;
        };
        /** RunFinished */
        RunFinished: {
            /** Score */
            score: number;
            /** My Best */
            my_best: number;
            /** Rank */
            rank: number | null;
        };
        /** RunStarted */
        RunStarted: {
            /**
             * Run Id
             * Format: uuid
             */
            run_id: string;
            /** Seed */
            seed: number;
        };
        /** RunnerStatus */
        RunnerStatus: {
            /**
             * Week Start
             * Format: date
             */
            week_start: string;
            /** Attempts Left */
            attempts_left: number;
            /** My Best */
            my_best: number | null;
            /** Top */
            top: components["schemas"]["RunnerTopRow"][];
        };
        /** RunnerTopRow */
        RunnerTopRow: {
            member: components["schemas"]["MemberPublic"];
            /** Score */
            score: number;
            /** Rank */
            rank: number;
        };
        /**
         * SeasonCoins
         * @description A season's end: the gold laurels it ended with (engraved on the trophy when the member
         *     played) and the coins they became; everyone then started again from the starting balance.
         */
        SeasonCoins: {
            season: components["schemas"]["SeasonRef"];
            /** Gold */
            gold: number;
            /** Amount */
            amount: number;
            trophy: components["schemas"]["SeasonEndTrophy"] | null;
        };
        /**
         * SeasonEndTrophy
         * @description The trophy of a season's end: its rank, ties sharing it, and how many got one.
         */
        SeasonEndTrophy: {
            /** Rank */
            rank: number;
            /** Podium */
            podium: boolean;
            /** Players */
            players: number;
        };
        /** SeasonOut */
        SeasonOut: {
            /** Year */
            year: number;
            /**
             * Name
             * @enum {string}
             */
            name: "spring" | "summer" | "autumn" | "winter";
            /**
             * Starts At
             * Format: date-time
             */
            starts_at: string;
            /**
             * Ends At
             * Format: date-time
             */
            ends_at: string;
        };
        /** SeasonRef */
        SeasonRef: {
            /** Year */
            year: number;
            /**
             * Name
             * @enum {string}
             */
            name: "spring" | "summer" | "autumn" | "winter";
        };
        /** SectionIn */
        SectionIn: {
            /** Name */
            name: string;
        };
        /** SectionOut */
        SectionOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Name */
            name: string;
            /** Position */
            position: number;
        };
        /** SectionPatch */
        SectionPatch: {
            /** Name */
            name?: string | null;
            /** Position */
            position?: number | null;
        };
        /** ShowcaseOut */
        ShowcaseOut: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "item" | "trophy" | "plaque";
            item?: components["schemas"]["CatalogItemOut"] | null;
            trophy?: components["schemas"]["TrophyOut"] | null;
            plaque?: components["schemas"]["WheelPlaque"] | null;
        };
        /**
         * ShowcaseRef
         * @description An object of the member's collection, one of their engraved trophies, or one of the gold
         *     plaques of their Scoops (its spin's id).
         */
        ShowcaseRef: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "item" | "trophy" | "plaque";
            /**
             * Id
             * Format: uuid
             */
            id: string;
        };
        /**
         * SpecialEditionOut
         * @description The published result of a prono: who won what, and whether the pot was lost.
         */
        SpecialEditionOut: {
            /** Settlement Seq */
            settlement_seq: number;
            /**
             * Kind
             * @enum {string}
             */
            kind: "resolution" | "correction" | "cancellation";
            /** Result */
            result: string | null;
            /**
             * Settled At
             * Format: date-time
             */
            settled_at: string;
            settled_by: components["schemas"]["MemberPublic"];
            /** Pot */
            pot: number;
            /** Pot Lost */
            pot_lost: boolean;
            /** Winners */
            winners: components["schemas"]["WinnerOut"][];
        };
        /** Template */
        Template: {
            /** Key */
            key: string;
            /** Name */
            name: string;
            image: components["schemas"]["PixelImage"];
        };
        /** TrophyOut */
        TrophyOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            season: components["schemas"]["SeasonRef"];
            /** Score */
            score: number;
            /** Rank */
            rank: number;
            /** Podium */
            podium: boolean;
        };
        /**
         * UnreadNotifications
         * @description The bubbles of the menus: the unread notifications that still lead to a prono, counted
         *     beside « Pronos », then on the list's filters and on each prono.
         */
        UnreadNotifications: {
            /** Total */
            total: number;
            /** Pronos */
            pronos: components["schemas"]["UnreadProno"][];
        };
        /**
         * UnreadProno
         * @description A prono with notifications the member has not read: its state and section say under which
         *     filters of the list it stands.
         */
        UnreadProno: {
            /**
             * Prono Id
             * Format: uuid
             */
            prono_id: string;
            /**
             * State
             * @enum {string}
             */
            state: "proposed" | "rejected" | "scheduled" | "open" | "closed" | "resolved" | "cancelled";
            /**
             * Section Id
             * Format: uuid
             */
            section_id: string;
            /** Unread */
            unread: number;
        };
        /** UploadOut */
        UploadOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Width */
            width: number;
            /** Height */
            height: number;
        };
        /** ValidateIn */
        ValidateIn: {
            /** Base Gain */
            base_gain?: number | null;
        };
        /** ValidationError */
        ValidationError: {
            /** Location */
            loc: (string | number)[];
            /** Message */
            msg: string;
            /** Error Type */
            type: string;
            /** Input */
            input?: unknown;
            /** Context */
            ctx?: Record<string, never>;
        };
        /**
         * VapidKey
         * @description The server's public key for `pushManager.subscribe`; null when push is not set up.
         */
        VapidKey: {
            /** Key */
            key: string | null;
        };
        /**
         * WeeklyCoins
         * @description Monday's conversion: the gold laurels of that moment and the coins they became.
         */
        WeeklyCoins: {
            /**
             * Week Start
             * Format: date
             */
            week_start: string;
            /** Gold */
            gold: number;
            /** Amount */
            amount: number;
        };
        /** WeeklySeenIn */
        WeeklySeenIn: {
            /**
             * Week Start
             * Format: date
             */
            week_start: string;
        };
        /**
         * WheelChestOut
         * @description A prize of the chest and its weight, out of the chest's total; how many times the
         *     newsroom's chests gave it, and the member's.
         */
        WheelChestOut: {
            /**
             * Prize
             * @enum {string}
             */
            prize: "volley" | "frame_coupon" | "animation_coupon" | "scoop";
            /** Weight */
            weight: number;
            /** Drawn */
            drawn: number;
            /** Drawn Mine */
            drawn_mine: number;
        };
        /**
         * WheelCouponOut
         * @description A share off one object of a kind, kept until a purchase uses it (never with the deal of
         *     the week: the better of the two).
         */
        WheelCouponOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "color" | "frame" | "animation";
            /** Discount Pct */
            discount_pct: number;
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
        };
        /**
         * WheelForce
         * @description In development only (not_found anywhere else): the outcome every spin gets, chosen on the
         *     wheel's page, until it is set back to null and chance.
         */
        WheelForce: {
            /** Outcome */
            outcome: ("laurel" | "respin" | "wordle_double" | "headline" | "coins" | "color_coupon" | "chest:volley" | "chest:frame_coupon" | "chest:animation_coupon" | "chest:scoop") | null;
        };
        /**
         * WheelHolder
         * @description The member who holds the paparazzi flash: one in the newsroom at a time, the last to find
         *     the Scoop.
         */
        WheelHolder: {
            /**
             * Member Id
             * Format: uuid
             */
            member_id: string;
            /** Pseudo */
            pseudo: string;
        };
        /**
         * WheelPlaque
         * @description A gold plaque of the Scoop: its number in the newsroom and its day. `id`: its spin's, which
         *     the press card's showcase refers to.
         */
        WheelPlaque: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Number */
            number: number;
            /**
             * Day
             * Format: date
             */
            day: string;
        };
        /**
         * WheelReward
         * @description What a spin gave: laurels, coins (also a coupon's, when the member owns its kind whole:
         *     `fallback`, and the Scoop's), spins kept, a Wordle to double, a coupon, a Scoop and the
         *     spins it gave every active member of the newsroom (`round_spins`).
         */
        WheelReward: {
            /**
             * Laurels
             * @default 0
             */
            laurels: number;
            /**
             * Coins
             * @default 0
             */
            coins: number;
            /**
             * Spins
             * @default 0
             */
            spins: number;
            /**
             * Wordle Double
             * @default false
             */
            wordle_double: boolean;
            coupon?: components["schemas"]["WheelCouponOut"] | null;
            /**
             * Fallback
             * @default false
             */
            fallback: boolean;
            scoop?: components["schemas"]["WheelPlaque"] | null;
            /**
             * Round Spins
             * @default 0
             */
            round_spins: number;
        };
        /**
         * WheelSectorOut
         * @description A sector of the wheel, clockwise from the pointer, as wide as its weight (per mille): one
         *     per slice. `drawn`: how many times the newsroom's spins stopped on it, `drawn_mine` of them
         *     the member's.
         */
        WheelSectorOut: {
            /**
             * Slice
             * @enum {string}
             */
            slice: "laurel" | "respin" | "wordle_double" | "headline" | "coins" | "color_coupon" | "chest";
            /** Weight */
            weight: number;
            /** Drawn */
            drawn: number;
            /** Drawn Mine */
            drawn_mine: number;
        };
        /**
         * WheelSpinOut
         * @description A spin: the sector the wheel stops on, the chest's prize when it stopped on the chest,
         *     what it gave, and the wheel afterwards.
         */
        WheelSpinOut: {
            /** Sector */
            sector: number;
            /**
             * Slice
             * @enum {string}
             */
            slice: "laurel" | "respin" | "wordle_double" | "headline" | "coins" | "color_coupon" | "chest";
            /** Prize */
            prize: ("volley" | "frame_coupon" | "animation_coupon" | "scoop") | null;
            reward: components["schemas"]["WheelReward"];
            status: components["schemas"]["WheelStatus"];
        };
        /** WheelStatus */
        WheelStatus: {
            /** Free Spin */
            free_spin: boolean;
            /** Spins */
            spins: number;
            /**
             * Next Free At
             * Format: date-time
             */
            next_free_at: string;
            /** Wordle Doubles */
            wordle_doubles: number;
            /** Sectors */
            sectors: components["schemas"]["WheelSectorOut"][];
            /** Chest */
            chest: components["schemas"]["WheelChestOut"][];
            /** Coupons */
            coupons: components["schemas"]["WheelCouponOut"][];
            /** Plaques */
            plaques: components["schemas"]["WheelPlaque"][];
            flash_holder: components["schemas"]["WheelHolder"] | null;
        };
        /**
         * WheelSummary
         * @description La roue de la fortune on la une: the day's free spin still there (Paris), and the spins
         *     kept for later (« Deuxième édition », the chest's « Rafale », a Scoop's round on the house).
         */
        WheelSummary: {
            /** Free Spin */
            free_spin: boolean;
            /** Spins */
            spins: number;
        };
        /** WinnerOut */
        WinnerOut: {
            member: components["schemas"]["MemberPublic"];
            /**
             * Bet Id
             * Format: uuid
             */
            bet_id: string;
            /** Stake */
            stake: number;
            /** Payout */
            payout: number;
            /** Base Gain */
            base_gain: number;
            /** Early Bird */
            early_bird: number;
            /** Pot Share */
            pot_share: number;
            /** In Coins */
            in_coins: boolean;
        };
        /** WordleGuessIn */
        WordleGuessIn: {
            /** Word */
            word: string;
        };
        /** WordleLevelIn */
        WordleLevelIn: {
            /**
             * Level
             * @enum {integer}
             */
            level: 1 | 2 | 3;
        };
        /**
         * WordleRankingRow
         * @description A member whose game of the day is over: `rank` among those who found the word, null for
         *     those who lost; `tries`, 7 for a word found at the last chance; `streak`, their chain of
         *     wins, the day's game counted. Never a letter of their tries.
         */
        WordleRankingRow: {
            member: components["schemas"]["MemberPublic"];
            /** Rank */
            rank: number | null;
            /**
             * State
             * @enum {string}
             */
            state: "won" | "lost";
            /** Tries */
            tries: number;
            /** Streak */
            streak: number;
            /** Is Me */
            is_me: boolean;
        };
        /**
         * WordleStatus
         * @description The member's Wordle of the day (Paris). `solution` only once it is over; `laurels` and
         *     `streak_bonus` only once won: what the tries paid (32, 8, 6, 4, 2 and 1 laurels from the
         *     first try to the sixth), and what the chain of wins paid on top, the rank of its stage, the
         *     day's win counted (1 from 3 to 8, 2 from 9 to 26…; 0 below 3).
         *     `level`: the word's difficulty, the rank of its tier in the word file, from 1 (the most
         *     common words) to 6; null for a word of the lists written by hand. A word of level 4 or more
         *     gives a last chance once six tries missed: the game goes on with `tries_left` 1 and `hint`,
         *     the word's letters in capitals and alphabetical order, between spaces (« A I M N T » for
         *     « matin », « B E E L L » for « belle »); `hint` is null the rest of the time. Found at the
         *     seventh try, the word is a win for the chain with `laurels` and `streak_bonus` 0.
         *     `streak`: the member's chain of wins. `ranking`: the newsroom's active members whose game
         *     of the day is over, those who found the word first, from the fewest tries and, on a tie,
         *     the first to find; then those who lost, in the order they ended.
         */
        WordleStatus: {
            /**
             * Day
             * Format: date
             */
            day: string;
            /**
             * State
             * @enum {string}
             */
            state: "playing" | "won" | "lost";
            /** Level */
            level: number | null;
            /** Tries */
            tries: components["schemas"]["WordleTry"][];
            /** Tries Left */
            tries_left: number;
            /** Hint */
            hint: string | null;
            /** Laurels */
            laurels: number | null;
            /** Streak Bonus */
            streak_bonus: number | null;
            /**
             * Doubled
             * @default false
             */
            doubled: boolean;
            /** Solution */
            solution: string | null;
            streak: components["schemas"]["WordleStreakOut"];
            /** Ranking */
            ranking: components["schemas"]["WordleRankingRow"][];
        };
        /**
         * WordleStreakOut
         * @description A member's chain of Wordle wins (« chaîne de victoires »), day after day (Paris) from their
         *     first game: `current` days won in a row, today only once its game is over. A day missed
         *     (lost, unfinished, not played) sends it back to 0 unless the joker of its stage keeps it:
         *     `joker` says whether that joker is still there, never below 3. The stages are the powers of
         *     3 (from 3 to 8, from 9 to 26…); each new one brings a joker back.
         */
        WordleStreakOut: {
            /** Current */
            current: number;
            /** Joker */
            joker: boolean;
        };
        /** WordleTry */
        WordleTry: {
            /** Word */
            word: string;
            /** Marks */
            marks: ("correct" | "present" | "absent")[];
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    health_api_health_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Health"];
                };
            };
        };
    };
    get_content_api_content_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Content"];
                };
            };
        };
    };
    login_api_auth_login_get: {
        parameters: {
            query?: {
                action?: "login" | "signup" | "password" | "forgot";
                suite?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            303: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    callback_api_auth_callback_get: {
        parameters: {
            query?: {
                code?: string | null;
                state?: string | null;
                error?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            303: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    logout_api_auth_logout_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    backchannel_logout_api_auth_backchannel_logout_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/x-www-form-urlencoded": components["schemas"]["Body_backchannel_logout_api_auth_backchannel_logout_post"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Jeton refusé */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    resend_verification_api_auth_verify_email_resend_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    get_me_api_me_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Me"];
                };
            };
        };
    };
    delete_me_api_me_delete: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AccountDeletion"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    update_me_api_me_patch: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MePatch"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Me"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    export_my_data_api_me_export_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Un fichier JSON à télécharger */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
        };
    };
    get_prefs_api_me_notification_prefs_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NotificationPrefItem"][];
                };
            };
        };
    };
    put_prefs_api_me_notification_prefs_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NotificationPrefItem"][];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NotificationPrefItem"][];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    vapid_public_key_api_push_vapid_public_key_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VapidKey"];
                };
            };
        };
    };
    subscribe_api_me_push_subscriptions_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PushSubscriptionIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PushSubscriptionOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    unsubscribe_api_me_push_subscriptions__subscription_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                subscription_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_org_api_orgs_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OrgIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrgCreated"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_org_api_orgs__org_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Org"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_org_api_orgs__org_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    update_org_api_orgs__org_id__patch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OrgPatch"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Org"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    renew_access_code_api_orgs__org_id__access_code_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AccessCodeOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    disable_access_code_api_orgs__org_id__access_code_delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_sections_api_orgs__org_id__sections_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SectionOut"][];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_section_api_orgs__org_id__sections_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SectionIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SectionOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_section_api_orgs__org_id__sections__section_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                section_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    update_section_api_orgs__org_id__sections__section_id__patch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                section_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SectionPatch"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SectionOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_members_api_orgs__org_id__members_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MemberListed"][];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    leave_api_orgs__org_id__members_me_delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    update_my_profile_api_orgs__org_id__members_me_patch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MemberPatch"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MemberSelf"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    my_ledger_api_orgs__org_id__members_me_ledger_get: {
        parameters: {
            query?: {
                cursor?: string | null;
                limit?: number;
            };
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LedgerPage"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    change_role_api_orgs__org_id__members__member_id__role_patch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                member_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RoleIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MemberPublic"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_press_card_api_orgs__org_id__members__member_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                member_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PressCard"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    remove_member_api_orgs__org_id__members__member_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                member_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    adjust_laurels_api_orgs__org_id__members__member_id__adjustments_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                member_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AdjustmentIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LedgerEntryOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_invitations_api_orgs__org_id__invitations_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InvitationOut"][];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_invitation_api_orgs__org_id__invitations_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LinkInvitationIn"] | components["schemas"]["EmailInvitationIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InvitationCreated"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    revoke_invitation_api_orgs__org_id__invitations__invitation_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                invitation_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    preview_join_api_join_preview_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["JoinSource"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["JoinPreview"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    join_api_join_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["JoinIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Joined"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_front_page_api_orgs__org_id__front_page_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FrontPage"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_pronos_api_orgs__org_id__pronos_get: {
        parameters: {
            query?: {
                state?: string[];
                section?: string | null;
                cursor?: string | null;
                limit?: number;
            };
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PronoList"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_prono_api_orgs__org_id__pronos_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PronoIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PronoDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_prono_api_orgs__org_id__pronos__prono_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PronoDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_prono_api_orgs__org_id__pronos__prono_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    edit_prono_api_orgs__org_id__pronos__prono_id__patch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PronoPatch"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PronoDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    validate_proposal_api_orgs__org_id__pronos__prono_id__validate_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ValidateIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PronoDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    reject_proposal_api_orgs__org_id__pronos__prono_id__reject_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RejectIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PronoDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    add_reaction_api_orgs__org_id__pronos__prono_id__reactions__emoji__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
                emoji: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    remove_reaction_api_orgs__org_id__pronos__prono_id__reactions__emoji__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
                emoji: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_briefs_api_orgs__org_id__briefs_get: {
        parameters: {
            query?: {
                state?: "draft" | "scheduled" | "published";
                cursor?: string | null;
                limit?: number;
            };
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BriefList"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_brief_api_orgs__org_id__briefs_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BriefIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BriefDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_brief_api_orgs__org_id__briefs__brief_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                brief_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BriefDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_brief_api_orgs__org_id__briefs__brief_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                brief_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    edit_brief_api_orgs__org_id__briefs__brief_id__patch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                brief_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BriefPatch"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BriefDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    add_reaction_api_orgs__org_id__briefs__brief_id__reactions__emoji__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                brief_id: string;
                emoji: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    remove_reaction_api_orgs__org_id__briefs__brief_id__reactions__emoji__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                brief_id: string;
                emoji: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_messages_api_orgs__org_id__pronos__prono_id__messages_get: {
        parameters: {
            query?: {
                before?: string | null;
                limit?: number;
            };
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MessagePage"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    write_message_api_orgs__org_id__pronos__prono_id__messages_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MessageIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MessageOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_message_api_orgs__org_id__pronos__prono_id__messages__message_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
                message_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    like_message_api_orgs__org_id__pronos__prono_id__messages__message_id__like_put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
                message_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    unlike_message_api_orgs__org_id__pronos__prono_id__messages__message_id__like_delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
                message_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    place_bet_api_orgs__org_id__pronos__prono_id__bets_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BetIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BetOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    close_api_orgs__org_id__pronos__prono_id__close_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PronoDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    resolve_api_orgs__org_id__pronos__prono_id__resolve_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResultIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PronoDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    correct_api_orgs__org_id__pronos__prono_id__correct_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResultIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PronoDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    cancel_result_api_orgs__org_id__pronos__prono_id__cancel_result_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CancelIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PronoDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    relaunch_api_orgs__org_id__pronos__prono_id__relaunch_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RelaunchIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PronoDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    cancel_api_orgs__org_id__pronos__prono_id__cancel_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CancelIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PronoDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_report_api_orgs__org_id__pronos__prono_id__reports_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                prono_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReportIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReportOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_reports_api_orgs__org_id__reports_get: {
        parameters: {
            query?: {
                state?: ("open" | "resolved" | "dismissed") | null;
            };
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReportDetail"][];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    handle_report_api_orgs__org_id__reports__report_id__handle_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                report_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["HandleIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReportOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_leaderboard_api_orgs__org_id__leaderboard_get: {
        parameters: {
            query?: {
                metric?: components["schemas"]["Metric"];
                period?: components["schemas"]["Period"];
            };
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Leaderboard"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    current_season_api_orgs__org_id__seasons_current_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SeasonOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_catalog_api_orgs__org_id__catalog_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CatalogEntry"][];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    purchase_api_orgs__org_id__catalog__item_id__purchase_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                item_id: string;
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["PurchaseIn"] | null;
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PurchaseOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    redeem_secret_code_api_orgs__org_id__secret_codes_redeem_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RedeemIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RedeemOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_weekly_api_orgs__org_id__coins_weekly_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WeeklyCoins"] | null;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    weekly_seen_api_orgs__org_id__coins_weekly_seen_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WeeklySeenIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_season_api_orgs__org_id__coins_season_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SeasonCoins"] | null;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    season_seen_api_orgs__org_id__coins_season_seen_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SeasonRef"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_games_api_orgs__org_id__games_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Games"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    start_run_api_orgs__org_id__games_runner_runs_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RunStarted"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    finish_run_api_orgs__org_id__games_runner_runs__run_id__finish_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                run_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RunFinishIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RunFinished"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_wordle_api_orgs__org_id__games_wordle_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WordleStatus"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    wordle_guess_api_orgs__org_id__games_wordle_guesses_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WordleGuessIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WordleStatus"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_pixel_api_orgs__org_id__games_pixel_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PixelStatus"] | null;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    guess_api_orgs__org_id__games_pixel_guesses_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PixelGuessIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PixelGuessOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_museum_api_orgs__org_id__games_pixel_museum_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PixelMuseumItem"][];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_queue_api_orgs__org_id__games_pixel_puzzles_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PixelQueueItem"][];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    post_puzzle_api_orgs__org_id__games_pixel_puzzles_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PixelPuzzleIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PixelQueueItem"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    edit_puzzle_api_orgs__org_id__games_pixel_puzzles__puzzle_id__patch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                puzzle_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PixelPuzzlePatch"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PixelQueueItem"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_schedule_api_orgs__org_id__games_schedule_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GameSchedule"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    put_ordinary_week_api_orgs__org_id__games_schedule_default_put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GamesIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GameSchedule"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    put_week_api_orgs__org_id__games_schedule_weeks__week_start__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                week_start: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GamesIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GameSchedule"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_week_api_orgs__org_id__games_schedule_weeks__week_start__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                week_start: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GameSchedule"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    put_wordle_level_api_orgs__org_id__games_wordle_level_put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WordleLevelIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GameSchedule"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_wheel_api_orgs__org_id__games_wheel_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WheelStatus"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    spin_wheel_api_orgs__org_id__games_wheel_spins_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WheelSpinOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_wheel_force_api_orgs__org_id__games_wheel_force_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WheelForce"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    put_wheel_force_api_orgs__org_id__games_wheel_force_put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WheelForce"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WheelForce"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_public_card_api_public_cards__token__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                token: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublicCard"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    upload_image_api_orgs__org_id__uploads_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["Body_upload_image_api_orgs__org_id__uploads_post"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UploadOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_image_api_orgs__org_id__uploads__upload_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                upload_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_features_api_features_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Features"];
                };
            };
        };
    };
    list_notifications_api_orgs__org_id__notifications_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NotificationList"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    unread_api_orgs__org_id__notifications_unread_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UnreadNotifications"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    read_all_api_orgs__org_id__notifications_read_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["NotificationReadIn"] | null;
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    read_one_api_orgs__org_id__notifications__notification_id__read_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                notification_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_brief_messages_api_orgs__org_id__briefs__brief_id__messages_get: {
        parameters: {
            query?: {
                before?: string | null;
                limit?: number;
            };
            header?: never;
            path: {
                org_id: string;
                brief_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MessagePage"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    write_brief_message_api_orgs__org_id__briefs__brief_id__messages_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                brief_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MessageIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MessageOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_brief_message_api_orgs__org_id__briefs__brief_id__messages__message_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                brief_id: string;
                message_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    like_brief_message_api_orgs__org_id__briefs__brief_id__messages__message_id__like_put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                brief_id: string;
                message_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    unlike_brief_message_api_orgs__org_id__briefs__brief_id__messages__message_id__like_delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                org_id: string;
                brief_id: string;
                message_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
}
