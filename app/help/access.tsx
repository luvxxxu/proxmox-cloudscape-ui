import { HelpTopic, PVE_DOCS, type HelpTopics } from "./types";

const docs = (anchor: string) => `${PVE_DOCS.userManagement}#${anchor}`;

const topics: HelpTopics = {
  "permissions.users": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="사용자" learnMore={[{ href: docs("pveum_users"), text: "Proxmox VE 사용자 관리" }]}>
      <p>사용자 ID는 <code>name@realm</code> 형식입니다. 영역(realm)은 사용자가 어디서 인증하는지 결정합니다. 예를 들어 <code>root@pam</code>은 노드의 Linux 계정을, <code>operator@pve</code>는 Proxmox VE 인증 서버의 계정을 사용합니다.</p>
      <h3>상태</h3>
      <ul>
        <li><strong>활성</strong>: 로그인하고 API 토큰을 사용할 수 있습니다.</li>
        <li><strong>비활성</strong>: 로그인할 수 없으며 API 토큰도 사용할 수 없습니다.</li>
        <li><strong>만료됨</strong>: 만료일이 지나 로그인할 수 없습니다.</li>
      </ul>
      <p>권한은 사용자에게 직접 부여하거나 사용자가 속한 그룹을 통해 부여합니다. 사용자를 선택하고 <strong>작업</strong>에서 편집, 비밀번호 변경, API 토큰 및 2단계 인증 관리를 선택합니다.</p>
      <p><code>root@pam</code> 슈퍼유저는 삭제할 수 없습니다.</p>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="Users" learnMore={[{ href: docs("pveum_users"), text: "Proxmox VE user management" }]}>
      <p>A user ID has the format <code>name@realm</code>. The realm decides where the user authenticates. For example, <code>root@pam</code> uses the node&apos;s Linux account and <code>operator@pve</code> uses the Proxmox VE authentication server.</p>
      <h3>Status</h3>
      <ul>
        <li><strong>Enabled</strong>: the user can sign in and use API tokens.</li>
        <li><strong>Disabled</strong>: the user can&apos;t sign in, and its API tokens don&apos;t work.</li>
        <li><strong>Expired</strong>: the expiration date has passed, so the user can&apos;t sign in.</li>
      </ul>
      <p>Grant permissions to a user directly, or to a group the user belongs to. Select a user, then use <strong>Actions</strong> to edit it, change its password, or manage its API tokens and two-factor authentication.</p>
      <p>You can&apos;t delete the <code>root@pam</code> superuser.</p>
    </HelpTopic>
  ),

  "permissions.userDetail": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="사용자 세부 정보" learnMore={[{ href: docs("pveum_users"), text: "사용자" }, { href: docs("pveum_tokens"), text: "API 토큰" }, { href: docs("pveum_tfa_auth"), text: "2단계 인증" }]}>
      <p>사용자 프로필과 접근 설정을 한곳에서 확인합니다.</p>
      <dl>
        <dt>그룹</dt>
        <dd>사용자가 속한 그룹입니다. 사용자는 각 그룹에 부여된 권한을 받습니다.</dd>
        <dt>API 토큰</dt>
        <dd>스크립트와 자동화 도구가 비밀번호 없이 API를 호출하는 데 사용합니다. 시크릿은 생성할 때 한 번만 표시됩니다.</dd>
        <dt>2단계 인증</dt>
        <dd>TOTP, 보안 키(WebAuthn), YubiKey OTP, 복구 코드를 관리합니다. 실패한 시도가 너무 많아 잠긴 경우 잠금을 해제합니다.</dd>
        <dt>권한</dt>
        <dd>사용자 또는 토큰에 실제로 적용되는 유효 권한을 경로별로 보여 줍니다.</dd>
      </dl>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="User details" learnMore={[{ href: docs("pveum_users"), text: "Users" }, { href: docs("pveum_tokens"), text: "API tokens" }, { href: docs("pveum_tfa_auth"), text: "Two-factor authentication" }]}>
      <p>Review a user&apos;s profile and access settings in one place.</p>
      <dl>
        <dt>Groups</dt>
        <dd>The groups the user belongs to. The user gets the permissions granted to each group.</dd>
        <dt>API tokens</dt>
        <dd>Scripts and automation tools use tokens to call the API without a password. A token&apos;s secret is shown only once, when you create it.</dd>
        <dt>Two-factor authentication</dt>
        <dd>Manage TOTP, security keys (WebAuthn), YubiKey OTP, and recovery codes. Unlock the factors after too many failed attempts.</dd>
        <dt>Permissions</dt>
        <dd>The effective privileges of the user or one of its tokens on each path.</dd>
      </dl>
    </HelpTopic>
  ),

  "permissions.tokens": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="API 토큰" learnMore={[{ href: docs("pveum_tokens"), text: "API 토큰" }]}>
      <p>API 토큰을 사용하면 비밀번호나 2단계 인증 없이 API를 호출할 수 있습니다. 토큰 ID는 <code>user@realm!token-id</code> 형식이며 요청 헤더 <code>Authorization: PVEAPIToken=ID=SECRET</code>으로 전달합니다.</p>
      <h3>권한 분리</h3>
      <p>권한을 분리한 토큰(권장)은 토큰 자체에 부여한 권한만 사용하며, 유효 권한은 사용자 권한과 토큰 권한의 교집합입니다. 분리하지 않은 토큰은 사용자의 모든 권한을 가집니다.</p>
      <p>시크릿은 생성하거나 재생성할 때 한 번만 표시됩니다. 유출된 경우 시크릿을 재생성하거나 토큰을 삭제하세요.</p>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="API tokens" learnMore={[{ href: docs("pveum_tokens"), text: "API tokens" }]}>
      <p>API tokens let applications call the API without a password or two-factor authentication. A token ID has the format <code>user@realm!token-id</code> and is sent in the <code>Authorization: PVEAPIToken=ID=SECRET</code> request header.</p>
      <h3>Privilege separation</h3>
      <p>A separated token (recommended) uses only the permissions granted to the token itself, and its effective privileges are the intersection of the user&apos;s and the token&apos;s. A token without separation has all of its user&apos;s permissions.</p>
      <p>The secret is shown only once, when you create or regenerate it. If a secret leaks, regenerate it or delete the token.</p>
    </HelpTopic>
  ),

  "permissions.tfa": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="2단계 인증" learnMore={[{ href: docs("pveum_tfa_auth"), text: "2단계 인증" }]}>
      <p>2단계 인증은 비밀번호 외에 두 번째 인증 수단을 요구합니다.</p>
      <ul>
        <li><strong>TOTP</strong>: 인증 앱이 생성하는 시간 기반 일회용 코드입니다.</li>
        <li><strong>보안 키 또는 패스키</strong>: WebAuthn을 사용합니다. 데이터센터 옵션에서 WebAuthn 신뢰 당사자 ID와 origin을 이 사이트에 맞게 설정해야 합니다.</li>
        <li><strong>YubiKey OTP</strong>: 영역에 Yubico 설정이 필요합니다.</li>
        <li><strong>복구 코드</strong>: 다른 인증 수단을 잃었을 때 한 번씩 사용할 수 있는 코드입니다.</li>
      </ul>
      <p>실패한 시도가 너무 많으면 Proxmox VE가 TOTP 또는 모든 인증 수단을 잠급니다. 사용자를 확인한 뒤 <strong>잠금 해제</strong>를 선택합니다.</p>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="Two-factor authentication" learnMore={[{ href: docs("pveum_tfa_auth"), text: "Two-factor authentication" }]}>
      <p>Two-factor authentication requires a second factor in addition to the password.</p>
      <ul>
        <li><strong>TOTP</strong>: time-based one-time codes from an authenticator app.</li>
        <li><strong>Security key or passkey</strong>: uses WebAuthn. The WebAuthn relying party ID and origin in the datacenter options must match this site.</li>
        <li><strong>YubiKey OTP</strong>: requires a Yubico configuration on the realm.</li>
        <li><strong>Recovery codes</strong>: single-use codes for when the other factors are lost.</li>
      </ul>
      <p>After too many failed attempts, Proxmox VE locks TOTP or all factors. Verify the user&apos;s identity, then choose <strong>Unlock</strong>.</p>
    </HelpTopic>
  ),

  "permissions.groups": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="그룹" learnMore={[{ href: docs("pveum_groups"), text: "그룹" }]}>
      <p>그룹은 사용자의 모음입니다. 사용자마다 권한을 부여하는 대신 그룹에 권한을 부여하면 관리가 간단해집니다.</p>
      <p>그룹 멤버십은 사용자 편집 화면에서 변경합니다. 그룹을 삭제하면 멤버는 그룹을 통해 받은 권한을 잃습니다.</p>
      <p>그룹 ID에는 영문자, 숫자, 마침표, 하이픈, 밑줄을 사용할 수 있습니다.</p>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="Groups" learnMore={[{ href: docs("pveum_groups"), text: "Groups" }]}>
      <p>A group is a collection of users. Granting permissions to a group instead of to each user keeps access management simple.</p>
      <p>Change a user&apos;s group membership when you edit the user. When you delete a group, its members lose the permissions they got through the group.</p>
      <p>Group IDs can contain letters, digits, periods, hyphens, and underscores.</p>
    </HelpTopic>
  ),

  "permissions.roles": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="역할" learnMore={[{ href: docs("pveum_roles"), text: "역할" }, { href: docs("pveum_permission_management"), text: "권한 관리" }]}>
      <p>역할은 권한(privilege)의 묶음입니다. 예를 들어 <code>PVEVMUser</code>는 VM을 보고, 콘솔에 접근하고, 전원을 관리하는 권한을 포함합니다.</p>
      <p><strong>기본 제공</strong> 역할은 Proxmox VE가 정의하며 변경할 수 없습니다. 필요한 권한만 포함하는 <strong>사용자 정의</strong> 역할을 만들 수 있습니다.</p>
      <p>권한 이름은 <code>VM.PowerMgmt</code>처럼 객체 유형과 작업을 나타냅니다. 역할 자체는 접근을 허용하지 않으며, 권한 페이지에서 경로에 대해 부여해야 적용됩니다.</p>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="Roles" learnMore={[{ href: docs("pveum_roles"), text: "Roles" }, { href: docs("pveum_permission_management"), text: "Permission management" }]}>
      <p>A role is a named set of privileges. For example, <code>PVEVMUser</code> can view VMs, open their consoles, and manage their power state.</p>
      <p>Proxmox VE defines the <strong>built-in</strong> roles, and you can&apos;t change them. Create <strong>custom</strong> roles that contain only the privileges you need.</p>
      <p>Privilege names such as <code>VM.PowerMgmt</code> name an object type and an operation. A role grants nothing by itself: grant it on a path on the Permissions page.</p>
    </HelpTopic>
  ),

  "permissions.acl": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="권한" learnMore={[{ href: docs("pveum_permission_management"), text: "권한 관리" }]}>
      <p>권한(ACL 항목)은 경로에 대해 사용자, 그룹 또는 API 토큰에 역할을 부여합니다.</p>
      <dl>
        <dt>경로</dt>
        <dd><code>/</code>, <code>/vms/100</code>, <code>/storage/local</code>, <code>/pool/production</code>처럼 권한을 적용할 객체입니다.</dd>
        <dt>전파</dt>
        <dd>사용하면 하위 경로에도 역할이 적용됩니다. 하위 경로의 권한이 상위 경로의 권한보다 우선합니다.</dd>
      </dl>
      <p>같은 경로에서는 사용자에게 직접 부여한 권한이 그룹을 통해 받은 권한보다 우선합니다. 실제로 적용되는 권한은 사용자 세부 정보의 권한 탭에서 확인합니다.</p>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="Permissions" learnMore={[{ href: docs("pveum_permission_management"), text: "Permission management" }]}>
      <p>A permission (ACL entry) grants a role to a user, group, or API token on a path.</p>
      <dl>
        <dt>Path</dt>
        <dd>The object the permission applies to, such as <code>/</code>, <code>/vms/100</code>, <code>/storage/local</code>, or <code>/pool/production</code>.</dd>
        <dt>Propagate</dt>
        <dd>When on, the role also applies to every path below. Permissions on a deeper path override those inherited from a parent path.</dd>
      </dl>
      <p>On the same path, permissions granted to a user directly override those it gets through groups. To see the privileges that actually apply, open the user&apos;s details and choose the Permissions tab.</p>
    </HelpTopic>
  ),

  "permissions.acl.path": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="경로" learnMore={[{ href: docs("pveum_permission_management"), text: "객체와 경로" }]}>
      <p>권한은 객체 경로에 부여합니다. 자주 사용하는 경로는 다음과 같습니다.</p>
      <ul>
        <li><code>/</code>: 전체 데이터센터</li>
        <li><code>/vms</code>, <code>/vms/100</code>: 모든 VM과 컨테이너, 또는 특정 게스트</li>
        <li><code>/nodes/pve1</code>: 노드</li>
        <li><code>/storage/local</code>: 스토리지</li>
        <li><code>/pool/production</code>: 리소스 풀과 그 멤버</li>
        <li><code>/access/groups</code>, <code>/access/realm</code>: 사용자 및 영역 관리</li>
      </ul>
      <p>경로는 <code>/</code>로 시작해야 하며 공백이나 <code>..</code>를 포함할 수 없습니다.</p>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="Path" learnMore={[{ href: docs("pveum_permission_management"), text: "Objects and paths" }]}>
      <p>Permissions are granted on object paths. Common paths:</p>
      <ul>
        <li><code>/</code>: the whole datacenter</li>
        <li><code>/vms</code>, <code>/vms/100</code>: all VMs and containers, or one guest</li>
        <li><code>/nodes/pve1</code>: a node</li>
        <li><code>/storage/local</code>: a storage</li>
        <li><code>/pool/production</code>: a resource pool and its members</li>
        <li><code>/access/groups</code>, <code>/access/realm</code>: user and realm management</li>
      </ul>
      <p>A path starts with <code>/</code> and can&apos;t contain spaces or <code>..</code> segments.</p>
    </HelpTopic>
  ),

  "permissions.realms": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="인증 영역" learnMore={[{ href: docs("pveum_authentication_realms"), text: "인증 영역" }]}>
      <p>인증 영역은 사용자가 어디서 인증하는지 정의합니다. 사용자 ID의 <code>@</code> 뒤 부분이 영역입니다.</p>
      <dl>
        <dt>Linux PAM(pam)</dt>
        <dd>노드의 Linux 계정을 사용합니다. 클러스터의 각 노드에 계정이 있어야 합니다.</dd>
        <dt>Proxmox VE(pve)</dt>
        <dd>Proxmox VE가 클러스터 전체에 비밀번호를 저장합니다.</dd>
        <dt>LDAP, Active Directory</dt>
        <dd>디렉터리 서버로 인증합니다. 가능하면 LDAPS 또는 STARTTLS와 인증서 검증을 사용하세요.</dd>
        <dt>OpenID Connect</dt>
        <dd>외부 ID 제공자로 로그인합니다. 처음 로그인할 때 사용자를 자동으로 생성할 수 있습니다.</dd>
      </dl>
      <p>기본 제공 pam 및 pve 영역은 삭제할 수 없습니다.</p>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="Authentication realms" learnMore={[{ href: docs("pveum_authentication_realms"), text: "Authentication realms" }]}>
      <p>A realm defines where users authenticate. The part of a user ID after <code>@</code> is the realm.</p>
      <dl>
        <dt>Linux PAM (pam)</dt>
        <dd>Uses the node&apos;s Linux accounts. The account must exist on every node of the cluster.</dd>
        <dt>Proxmox VE (pve)</dt>
        <dd>Proxmox VE stores the passwords, cluster-wide.</dd>
        <dt>LDAP, Active Directory</dt>
        <dd>Authenticates against a directory server. Use LDAPS or STARTTLS with certificate verification when possible.</dd>
        <dt>OpenID Connect</dt>
        <dd>Signs users in through an external identity provider, and can create users automatically on first sign-in.</dd>
      </dl>
      <p>You can&apos;t delete the built-in pam and pve realms.</p>
    </HelpTopic>
  ),

  "permissions.realms.tfa": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="영역의 2단계 인증" learnMore={[{ href: docs("pveum_tfa_auth"), text: "2단계 인증" }]}>
      <p>영역에 2단계 인증을 설정하면 이 영역의 모든 사용자가 해당 방식을 사용해야 합니다.</p>
      <ul>
        <li><strong>OATH(TOTP)</strong>: <code>type=oath,digits=6,step=30</code>처럼 자릿수와 주기를 지정합니다.</li>
        <li><strong>Yubico</strong>: <code>type=yubico,id=ID,key=KEY</code>처럼 Yubico API 자격 증명이 필요합니다.</li>
      </ul>
      <p>사용자별 인증 수단(TOTP, WebAuthn, 복구 코드)은 사용자 세부 정보에서 관리합니다.</p>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="Realm two-factor authentication" learnMore={[{ href: docs("pveum_tfa_auth"), text: "Two-factor authentication" }]}>
      <p>Two-factor authentication on a realm requires every user of the realm to use that method.</p>
      <ul>
        <li><strong>OATH (TOTP)</strong>: set digits and period, for example <code>type=oath,digits=6,step=30</code>.</li>
        <li><strong>Yubico</strong>: needs Yubico API credentials, for example <code>type=yubico,id=ID,key=KEY</code>.</li>
      </ul>
      <p>Manage per-user factors (TOTP, WebAuthn, recovery codes) on the user&apos;s details page.</p>
    </HelpTopic>
  ),
};

export default topics;
