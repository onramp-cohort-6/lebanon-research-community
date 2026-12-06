# Frontend screenshots

Every page of the web app, taken on 2026-12-06 from the `web` container running on the mock API (`NEXT_PUBLIC_API_MOCKS=true`), signed in as the seeded member account. Desktop shots are 1440 px wide and show the whole page; mobile shots are 390 px wide at 2x.

Mocked pages look the same for every account. `/organizations` (the platform admin console) and `/welcome` (first visit after sign-up) call the real API and were retaken after the identity change: the first as `admin@cedarscholar.local`, the second as a new address. The pages that change by account are under [By role](#by-role).

| Page                                   | Path                       | Desktop                                   | Mobile                                  |
| :------------------------------------- | :------------------------- | :---------------------------------------- | :-------------------------------------- |
| Sign in                                | `/login`                   | [desktop](desktop/00-login.png)           | [mobile](mobile/00-login.png)           |
| Feed                                   | `/home`                    | [desktop](desktop/01-feed.png)            | [mobile](mobile/01-feed.png)            |
| Papers browser                         | `/papers`                  | [desktop](desktop/02-papers.png)          | [mobile](mobile/02-papers.png)          |
| Public paper                           | `/papers/:id`              | [desktop](desktop/03-paper.png)           | [mobile](mobile/03-paper.png)           |
| Post and comments                      | `/posts/:id`               | [desktop](desktop/04-post.png)            | [mobile](mobile/04-post.png)            |
| Search results                         | `/search?q=arabic`         | [desktop](desktop/05-search.png)          | [mobile](mobile/05-search.png)          |
| Clubs directory                        | `/clubs`                   | [desktop](desktop/06-clubs.png)           | [mobile](mobile/06-clubs.png)           |
| Club public page                       | `/clubs/:slug`             | [desktop](desktop/07-club.png)            | [mobile](mobile/07-club.png)            |
| My workspaces                          | `/w`                       | [desktop](desktop/08-workspaces.png)      | [mobile](mobile/08-workspaces.png)      |
| Workspace library                      | `/w/:slug`                 | [desktop](desktop/09-workspace.png)       | [mobile](mobile/09-workspace.png)       |
| Paper reader with AI                   | `/w/:slug/papers/:id`      | [desktop](desktop/10-workspace-paper.png) | [mobile](mobile/10-workspace-paper.png) |
| Library (saved posts)                  | `/library`                 | [desktop](desktop/11-library.png)         | [mobile](mobile/11-library.png)         |
| Reading list                           | `/library/collections/:id` | [desktop](desktop/12-reading-list.png)    | [mobile](mobile/12-reading-list.png)    |
| Researchers and institutions           | `/community`               | [desktop](desktop/13-community.png)       | [mobile](mobile/13-community.png)       |
| Researcher profile                     | `/community/:id`           | [desktop](desktop/14-profile.png)         | [mobile](mobile/14-profile.png)         |
| Achievement ledger                     | `/achievements`            | [desktop](desktop/15-achievements.png)    | [mobile](mobile/15-achievements.png)    |
| Verification queue (institution admin) | `/verification`            | [desktop](desktop/16-verification.png)    | [mobile](mobile/16-verification.png)    |
| Settings                               | `/settings`                | [desktop](desktop/17-settings.png)        | [mobile](mobile/17-settings.png)        |
| Institutions (platform admin)          | `/organizations`           | [desktop](desktop/18-organizations.png)   | [mobile](mobile/18-organizations.png)   |
| About                                  | `/about`                   | [desktop](desktop/19-about.png)           | [mobile](mobile/19-about.png)           |
| Privacy and AI                         | `/privacy`                 | [desktop](desktop/20-privacy.png)         | [mobile](mobile/20-privacy.png)         |
| Page not found                         | `any unknown path`         | [desktop](desktop/21-not-found.png)       | [mobile](mobile/21-not-found.png)       |
| First visit after sign-up              | `/welcome`                 | [desktop](desktop/22-welcome.png)         | [mobile](mobile/22-welcome.png)         |
| Settings after uploading a photo       | `/settings`                | [desktop](desktop/23-settings-photo.png)  | –                                       |

## Sign in

<img src="desktop/00-login.png" width="720" alt="Sign in, desktop"> <img src="mobile/00-login.png" width="195" alt="Sign in, mobile">

## Feed

<img src="desktop/01-feed.png" width="720" alt="Feed, desktop"> <img src="mobile/01-feed.png" width="195" alt="Feed, mobile">

## Papers browser

<img src="desktop/02-papers.png" width="720" alt="Papers browser, desktop"> <img src="mobile/02-papers.png" width="195" alt="Papers browser, mobile">

## Public paper

<img src="desktop/03-paper.png" width="720" alt="Public paper, desktop"> <img src="mobile/03-paper.png" width="195" alt="Public paper, mobile">

## Post and comments

<img src="desktop/04-post.png" width="720" alt="Post and comments, desktop"> <img src="mobile/04-post.png" width="195" alt="Post and comments, mobile">

## Search results

<img src="desktop/05-search.png" width="720" alt="Search results, desktop"> <img src="mobile/05-search.png" width="195" alt="Search results, mobile">

## Clubs directory

<img src="desktop/06-clubs.png" width="720" alt="Clubs directory, desktop"> <img src="mobile/06-clubs.png" width="195" alt="Clubs directory, mobile">

## Club public page

<img src="desktop/07-club.png" width="720" alt="Club public page, desktop"> <img src="mobile/07-club.png" width="195" alt="Club public page, mobile">

## My workspaces

<img src="desktop/08-workspaces.png" width="720" alt="My workspaces, desktop"> <img src="mobile/08-workspaces.png" width="195" alt="My workspaces, mobile">

## Workspace library

<img src="desktop/09-workspace.png" width="720" alt="Workspace library, desktop"> <img src="mobile/09-workspace.png" width="195" alt="Workspace library, mobile">

## Paper reader with AI

<img src="desktop/10-workspace-paper.png" width="720" alt="Paper reader with AI, desktop"> <img src="mobile/10-workspace-paper.png" width="195" alt="Paper reader with AI, mobile">

## Library (saved posts)

<img src="desktop/11-library.png" width="720" alt="Library (saved posts), desktop"> <img src="mobile/11-library.png" width="195" alt="Library (saved posts), mobile">

## Reading list

<img src="desktop/12-reading-list.png" width="720" alt="Reading list, desktop"> <img src="mobile/12-reading-list.png" width="195" alt="Reading list, mobile">

## Researchers and institutions

<img src="desktop/13-community.png" width="720" alt="Researchers and institutions, desktop"> <img src="mobile/13-community.png" width="195" alt="Researchers and institutions, mobile">

## Researcher profile

<img src="desktop/14-profile.png" width="720" alt="Researcher profile, desktop"> <img src="mobile/14-profile.png" width="195" alt="Researcher profile, mobile">

## Achievement ledger

<img src="desktop/15-achievements.png" width="720" alt="Achievement ledger, desktop"> <img src="mobile/15-achievements.png" width="195" alt="Achievement ledger, mobile">

## Verification queue (institution admin)

<img src="desktop/16-verification.png" width="720" alt="Verification queue (institution admin), desktop"> <img src="mobile/16-verification.png" width="195" alt="Verification queue (institution admin), mobile">

## Settings

<img src="desktop/17-settings.png" width="720" alt="Settings, desktop"> <img src="mobile/17-settings.png" width="195" alt="Settings, mobile">

## Institutions (platform admin)

<img src="desktop/18-organizations.png" width="720" alt="Institutions console, desktop"> <img src="mobile/18-organizations.png" width="195" alt="Institutions console, mobile">

## About

<img src="desktop/19-about.png" width="720" alt="About, desktop"> <img src="mobile/19-about.png" width="195" alt="About, mobile">

## Privacy and AI

<img src="desktop/20-privacy.png" width="720" alt="Privacy and AI, desktop"> <img src="mobile/20-privacy.png" width="195" alt="Privacy and AI, mobile">

## Page not found

<img src="desktop/21-not-found.png" width="720" alt="Page not found, desktop"> <img src="mobile/21-not-found.png" width="195" alt="Page not found, mobile">

## By role

Taken after the 2026-12-06 identity change. There are no global roles any more; these are the seeded accounts:

| Account           | Email                         | Rights                                          |
| :---------------- | :---------------------------- | :---------------------------------------------- |
| Platform admin    | `admin@cedarscholar.local`    | `isPlatformAdmin`: reviews institution requests |
| Institution admin | `research.office@aub.example` | `OrganizationAdmin` of all of AUB               |
| Researcher        | `elie.saad@aub.example`       | Affiliated with AUB, no admin rights            |

| Page                  | What changes                                           | Platform admin                                    | Institution admin                                    | Researcher                                    |
| :-------------------- | :----------------------------------------------------- | :------------------------------------------------ | :--------------------------------------------------- | :-------------------------------------------- |
| Account menu          | Platform admins get a "Platform admin" link            | [view](roles/platform-admin/01-account-menu.png)  | [view](roles/institution-admin/01-account-menu.png)  | [view](roles/researcher/01-account-menu.png)  |
| Institutions console  | Platform admins only                                   | [view](roles/platform-admin/02-organizations.png) | [view](roles/institution-admin/02-organizations.png) | [view](roles/researcher/02-organizations.png) |
| One institution (AUB) | Platform admins only                                   | [view](roles/platform-admin/03-organization.png)  | [view](roles/institution-admin/03-organization.png)  | [view](roles/researcher/03-organization.png)  |
| Settings              | Same for everyone                                      | [view](roles/platform-admin/04-settings.png)      | [view](roles/institution-admin/04-settings.png)      | [view](roles/researcher/04-settings.png)      |
| Verification queue    | Mocked, the same for everyone until the endpoint ships | [view](roles/platform-admin/05-verification.png)  | [view](roles/institution-admin/05-verification.png)  | [view](roles/researcher/05-verification.png)  |

The platform admin's console also has a [Listed tab](roles/platform-admin/02b-organizations-listed.png). The institutions pages call the real API, which allows only platform admins.

### Account menu

<table><tr><td><b>Platform admin</b><br><img src="roles/platform-admin/01-account-menu.png" width="300" alt="Account menu, Platform admin"></td><td><b>Institution admin</b><br><img src="roles/institution-admin/01-account-menu.png" width="300" alt="Account menu, Institution admin"></td><td><b>Researcher</b><br><img src="roles/researcher/01-account-menu.png" width="300" alt="Account menu, Researcher"></td></tr></table>

### Institutions console

<table><tr><td><b>Platform admin</b><br><img src="roles/platform-admin/02-organizations.png" width="300" alt="Institutions console, Platform admin"></td><td><b>Institution admin</b><br><img src="roles/institution-admin/02-organizations.png" width="300" alt="Institutions console, Institution admin"></td><td><b>Researcher</b><br><img src="roles/researcher/02-organizations.png" width="300" alt="Institutions console, Researcher"></td></tr></table>

### One institution (AUB)

<table><tr><td><b>Platform admin</b><br><img src="roles/platform-admin/03-organization.png" width="300" alt="One institution (AUB), Platform admin"></td><td><b>Institution admin</b><br><img src="roles/institution-admin/03-organization.png" width="300" alt="One institution (AUB), Institution admin"></td><td><b>Researcher</b><br><img src="roles/researcher/03-organization.png" width="300" alt="One institution (AUB), Researcher"></td></tr></table>

### Settings

<table><tr><td><b>Platform admin</b><br><img src="roles/platform-admin/04-settings.png" width="300" alt="Settings, Platform admin"></td><td><b>Institution admin</b><br><img src="roles/institution-admin/04-settings.png" width="300" alt="Settings, Institution admin"></td><td><b>Researcher</b><br><img src="roles/researcher/04-settings.png" width="300" alt="Settings, Researcher"></td></tr></table>

### Verification queue

<table><tr><td><b>Platform admin</b><br><img src="roles/platform-admin/05-verification.png" width="300" alt="Verification queue, Platform admin"></td><td><b>Institution admin</b><br><img src="roles/institution-admin/05-verification.png" width="300" alt="Verification queue, Institution admin"></td><td><b>Researcher</b><br><img src="roles/researcher/05-verification.png" width="300" alt="Verification queue, Researcher"></td></tr></table>
