import { HelpTopic, PVE_DOCS, type HelpTopics } from "./types";

/** Help topics for the preferences and API explorer pages. The dashboard itself has no help topic. */
const topics: HelpTopics = {
  "settings.preferences": ({ t, language }) => (
    <HelpTopic
      context={{ t, language }}
      header={language === "ko" ? "환경설정" : "Preferences"}
      learnMore={[{ href: PVE_DOCS.admin, text: language === "ko" ? "Proxmox VE 관리 가이드" : "Proxmox VE administration guide" }]}
    >
      {language === "ko" ? (
        <>
          <p>환경설정은 이 브라우저에서 콘솔이 표시되고 동작하는 방식을 정합니다. 값은 브라우저에 저장되며 Proxmox VE 서버나 다른 사용자에게는 영향을 주지 않습니다.</p>
          <p>값을 변경한 뒤 <strong>변경 사항 저장</strong>을 선택해야 적용됩니다. <strong>취소</strong>를 선택하면 저장하지 않은 변경 사항이 사라집니다.</p>
          <h3>표시</h3>
          <dl>
            <dt>테마</dt>
            <dd>라이트, 다크 또는 운영 체제 설정을 따르는 시스템 모드를 선택합니다.</dd>
            <dt>콘텐츠 밀도</dt>
            <dd>좁게를 선택하면 테이블과 양식의 간격이 줄어 한 화면에 더 많은 행이 표시됩니다.</dd>
            <dt>언어</dt>
            <dd>콘솔의 표시 언어입니다. 로그인 페이지에서도 변경할 수 있습니다.</dd>
            <dt>타임스탬프 형식</dt>
            <dd>최근 작업 같은 목록의 시간을 상대 시간(예: 5분 전), 절대 시간 또는 ISO 8601 형식으로 표시합니다.</dd>
          </dl>
          <h3>동작</h3>
          <dl>
            <dt>자동 새로고침 간격</dt>
            <dd>대시보드와 리소스 목록이 데이터를 다시 불러오는 주기입니다. 사용 안 함을 선택하면 새로고침 버튼을 선택할 때만 갱신됩니다.</dd>
            <dt>테이블 페이지 크기</dt>
            <dd>테이블 페이지당 기본 행 수입니다. 일부 테이블은 자체 환경설정에서 따로 변경할 수 있습니다.</dd>
            <dt>전원 작업 확인</dt>
            <dd>VM이나 컨테이너를 시작, 중지, 재부팅하기 전에 확인 대화 상자를 표시합니다.</dd>
          </dl>
        </>
      ) : (
        <>
          <p>Preferences control how the console looks and behaves in this browser. They&apos;re stored in the browser and don&apos;t change the Proxmox VE server or other users.</p>
          <p>Changes apply after you choose <strong>Save changes</strong>. Choose <strong>Cancel</strong> to discard unsaved changes.</p>
          <h3>Display</h3>
          <dl>
            <dt>Theme</dt>
            <dd>Choose light, dark, or system to follow your operating system setting.</dd>
            <dt>Content density</dt>
            <dd>Compact reduces spacing in tables and forms so more rows fit on screen.</dd>
            <dt>Language</dt>
            <dd>The display language of the console. You can also change it on the sign-in page.</dd>
            <dt>Timestamp format</dt>
            <dd>Shows times in lists such as recent tasks as relative (5 minutes ago), absolute, or ISO 8601 values.</dd>
          </dl>
          <h3>Behavior</h3>
          <dl>
            <dt>Auto-refresh interval</dt>
            <dd>How often the dashboard and resource lists reload data. Choose Off to update only when you choose the refresh button.</dd>
            <dt>Table page size</dt>
            <dd>The default number of rows on each table page. Some tables let you change it in their own preferences.</dd>
            <dt>Confirm power actions</dt>
            <dd>Shows a confirmation dialog before you start, stop, or reboot a VM or container.</dd>
          </dl>
        </>
      )}
    </HelpTopic>
  ),
  "apiExplorer.overview": ({ t, language }) => (
    <HelpTopic
      context={{ t, language }}
      header={language === "ko" ? "API 탐색기" : "API explorer"}
      learnMore={[
        { href: PVE_DOCS.api, text: language === "ko" ? "Proxmox VE API 뷰어" : "Proxmox VE API viewer" },
        { href: PVE_DOCS.userManagement, text: language === "ko" ? "사용자 및 권한 관리" : "User and permission management" },
      ]}
    >
      {language === "ko" ? (
        <>
          <p>API 탐색기는 공식 Proxmox VE API 문서의 모든 작업을 나열하고, 이 콘솔의 로그인 세션으로 작업을 실행합니다. 콘솔에 전용 페이지가 없는 기능을 사용할 때 유용합니다.</p>
          <h3>작업 실행</h3>
          <ul>
            <li>경로, 메서드 또는 설명으로 작업을 찾은 뒤 경로를 선택합니다.</li>
            <li>필수 매개변수를 입력합니다. <code>net[n]</code> 같은 반복 매개변수는 <code>net0</code>처럼 번호를 붙여 추가 매개변수에 JSON으로 입력합니다.</li>
            <li><code>GET</code> 작업은 <strong>조회</strong>를 선택하면 바로 실행됩니다. 변경 작업은 먼저 요청을 검토하며, <code>DELETE</code>는 경로를 입력해 확인해야 합니다.</li>
          </ul>
          <h3>권한과 보안</h3>
          <p>요청에는 로그인한 사용자의 권한이 적용됩니다. 각 작업에 필요한 권한은 <strong>필요 권한 및 반환 형식</strong>에서 확인합니다. 응답의 비밀번호나 토큰 같은 민감한 값은 기본적으로 숨겨집니다.</p>
          <p>작업 ID(UPID)를 반환하는 요청은 알림에서 진행 상황을 추적합니다.</p>
        </>
      ) : (
        <>
          <p>The API explorer lists every operation in the official Proxmox VE API documentation and runs them with your current console session. Use it for features that don&apos;t have a dedicated page in this console.</p>
          <h3>Run an operation</h3>
          <ul>
            <li>Find an operation by path, method, or description, and then select its path.</li>
            <li>Enter the required parameters. For indexed parameters such as <code>net[n]</code>, add a numbered key such as <code>net0</code> as JSON in the additional parameters.</li>
            <li><code>GET</code> operations run when you choose <strong>Read</strong>. Changes are reviewed first, and <code>DELETE</code> requires you to enter the path to confirm.</li>
          </ul>
          <h3>Permissions and security</h3>
          <p>Requests run with the permissions of the signed-in user. See <strong>Permissions and response format</strong> for the privileges an operation requires. Sensitive values in responses, such as passwords and tokens, are hidden by default.</p>
          <p>Requests that return a task ID (UPID) are tracked in notifications.</p>
        </>
      )}
    </HelpTopic>
  ),
};

export default topics;
