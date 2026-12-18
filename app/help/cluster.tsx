import { HelpTopic, PVE_DOCS, type HelpTopics } from "./types";

/** Help topics for cluster options, replication, HA, the datacenter firewall, and monitoring pages. */
const topics: HelpTopics = {
  "cluster.options": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "클러스터 옵션" : "Cluster options"}
        learnMore={[{ href: PVE_DOCS.cluster, text: ko ? "클러스터 관리자" : "Cluster manager" }]}
      >
        {ko ? (
          <>
            <p>클러스터 옵션은 데이터센터 구성 파일(datacenter.cfg)에 저장되며 클러스터의 모든 노드에 적용됩니다.</p>
            <h3>일반</h3>
            <p>콘솔 뷰어와 키보드 레이아웃은 VM과 컨테이너 콘솔의 기본값입니다. HTTP 프록시는 템플릿, 업데이트 같은 다운로드에 사용됩니다. MAC 접두사는 새 네트워크 장치의 MAC 주소를 생성할 때 사용됩니다.</p>
            <h3>마이그레이션 및 HA</h3>
            <p>마이그레이션 유형과 네트워크는 게스트를 다른 노드로 옮길 때의 기본값입니다. 신뢰할 수 있는 전용 네트워크에서만 비보안 마이그레이션을 사용하세요.</p>
            <p>값을 비워 두면 Proxmox VE 기본값이 적용됩니다.</p>
          </>
        ) : (
          <>
            <p>Cluster options are stored in the datacenter configuration file (datacenter.cfg) and apply to every node in the cluster.</p>
            <h3>General</h3>
            <p>The console viewer and keyboard layout are the defaults for VM and container consoles. The HTTP proxy is used for downloads such as templates and updates. The MAC prefix is used to generate MAC addresses for new network devices.</p>
            <h3>Migration and HA</h3>
            <p>Migration type and network are the defaults when you move guests between nodes. Use insecure migration only on a dedicated, trusted network.</p>
            <p>When you leave a value empty, the Proxmox VE default applies.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "cluster.options.haShutdownPolicy": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "HA 종료 정책" : "HA shutdown policy"}
        learnMore={[{ href: `${PVE_DOCS.ha}#ha_manager_shutdown_policy`, text: ko ? "HA 종료 정책" : "HA shutdown policy" }]}
      >
        {ko ? (
          <dl>
            <dt>조건부</dt>
            <dd>재부팅이면 동결하고, 종료이면 장애 조치합니다. 기본값입니다.</dd>
            <dt>동결</dt>
            <dd>서비스를 노드에 그대로 두고 노드가 돌아오면 다시 시작합니다.</dd>
            <dt>장애 조치</dt>
            <dd>노드가 펜싱되지 않으면 다른 노드에서 서비스를 복구합니다.</dd>
            <dt>마이그레이션</dt>
            <dd>노드가 종료되기 전에 실행 중인 서비스를 다른 노드로 라이브 마이그레이션합니다.</dd>
          </dl>
        ) : (
          <dl>
            <dt>Conditional</dt>
            <dd>Freezes services on reboot and fails them over on shutdown. This is the default.</dd>
            <dt>Freeze</dt>
            <dd>Keeps services on the node and starts them again when the node comes back.</dd>
            <dt>Failover</dt>
            <dd>Recovers services on another node if the node doesn&apos;t come back in time.</dd>
            <dt>Migrate</dt>
            <dd>Live-migrates running services to other nodes before the node shuts down.</dd>
          </dl>
        )}
      </HelpTopic>
    );
  },

  "cluster.replication": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "복제" : "Replication"}
        learnMore={[{ href: PVE_DOCS.replication, text: ko ? "스토리지 복제" : "Storage replication" }]}
      >
        {ko ? (
          <>
            <p>스토리지 복제는 일정에 따라 게스트의 로컬 ZFS 디스크를 다른 노드로 복사합니다. 마이그레이션 시간을 줄이고, 노드에 장애가 발생하면 HA가 최근 복사본으로 게스트를 복구할 수 있습니다.</p>
            <h3>상태</h3>
            <p>마지막 동기화, 다음 동기화, 소요 시간, 실패 횟수는 원본 노드에서 가져옵니다. 작업이 실패하면 오류 열과 로그를 확인하세요.</p>
            <h3>작업</h3>
            <dl>
              <dt>지금 실행</dt>
              <dd>다음 일정까지 기다리지 않고 작업을 예약합니다.</dd>
              <dt>로그 보기</dt>
              <dd>원본 노드에서 마지막 실행의 로그를 엽니다.</dd>
            </dl>
          </>
        ) : (
          <>
            <p>Storage replication copies the local ZFS disks of a guest to another node on a schedule. It shortens migrations, and if a node fails, HA can recover the guest from the latest copy.</p>
            <h3>Status</h3>
            <p>Last sync, next sync, duration, and failures come from the source node. When a job fails, check the error column and the log.</p>
            <h3>Actions</h3>
            <dl>
              <dt>Run now</dt>
              <dd>Schedules the job without waiting for the next scheduled time.</dd>
              <dt>Show log</dt>
              <dd>Opens the log of the last run from the source node.</dd>
            </dl>
          </>
        )}
      </HelpTopic>
    );
  },

  "cluster.replication.schedule": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "일정" : "Schedule"}
        learnMore={[{ href: `${PVE_DOCS.admin}#chapter_calendar_events`, text: ko ? "캘린더 이벤트" : "Calendar events" }]}
      >
        {ko ? (
          <>
            <p>일정은 systemd 캘린더 이벤트 형식을 사용합니다.</p>
            <dl>
              <dt>*/15</dt>
              <dd>15분마다</dd>
              <dt>*/30</dt>
              <dd>30분마다</dd>
              <dt>mon..fri 22:00</dt>
              <dd>평일 22시</dd>
              <dt>sat 02:30</dt>
              <dd>토요일 2시 30분</dd>
            </dl>
          </>
        ) : (
          <>
            <p>The schedule uses the systemd calendar event format.</p>
            <dl>
              <dt>*/15</dt>
              <dd>Every 15 minutes</dd>
              <dt>*/30</dt>
              <dd>Every 30 minutes</dd>
              <dt>mon..fri 22:00</dt>
              <dd>Weekdays at 22:00</dd>
              <dt>sat 02:30</dt>
              <dd>Saturdays at 02:30</dd>
            </dl>
          </>
        )}
      </HelpTopic>
    );
  },

  "cluster.haResources": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "HA 리소스" : "HA resources"}
        learnMore={[{ href: PVE_DOCS.ha, text: ko ? "고가용성" : "High availability" }]}
      >
        {ko ? (
          <>
            <p>HA 리소스는 HA 관리자가 감시하는 VM 또는 컨테이너입니다. 노드에 장애가 발생하면 HA가 게스트를 다른 노드에서 다시 시작합니다.</p>
            <h3>HA 관리자 상태</h3>
            <p>HA는 클러스터에 쿼럼이 있을 때만 동작합니다. 관리자 노드는 결정을 내리고, 각 노드의 로컬 리소스 관리자는 결정을 실행합니다.</p>
            <h3>상태 열</h3>
            <p>상태는 HA 관리자가 보고하는 현재 상태이고, 요청 상태는 구성된 목표 상태입니다.</p>
            <p>HA 리소스를 제거해도 게스트는 삭제되지 않습니다.</p>
          </>
        ) : (
          <>
            <p>HA resources are VMs or containers that the HA manager watches. If a node fails, HA starts the guest again on another node.</p>
            <h3>HA manager status</h3>
            <p>HA works only while the cluster has quorum. The manager node makes decisions, and the local resource manager on each node carries them out.</p>
            <h3>Status columns</h3>
            <p>Status is the current state that the HA manager reports. Requested state is the configured target state.</p>
            <p>Removing an HA resource doesn&apos;t delete the guest.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "cluster.haResources.state": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "요청 상태" : "Requested state"}
        learnMore={[{ href: `${PVE_DOCS.ha}#ha_manager_resource_config`, text: ko ? "리소스 구성" : "Resource configuration" }]}
      >
        {ko ? (
          <dl>
            <dt>시작됨</dt>
            <dd>게스트를 계속 실행합니다. 장애가 발생하면 다시 시작하거나 재배치합니다.</dd>
            <dt>중지됨</dt>
            <dd>게스트를 중지된 상태로 유지하지만 노드에 장애가 발생하면 재배치합니다.</dd>
            <dt>비활성화됨</dt>
            <dd>게스트를 중지하고 복구하지 않습니다.</dd>
            <dt>무시됨</dt>
            <dd>HA가 게스트를 관리하지 않습니다. 직접 관리하는 동안 사용합니다.</dd>
          </dl>
        ) : (
          <dl>
            <dt>Started</dt>
            <dd>Keeps the guest running. HA restarts or relocates it after a failure.</dd>
            <dt>Stopped</dt>
            <dd>Keeps the guest stopped, but relocates it if its node fails.</dd>
            <dt>Disabled</dt>
            <dd>Stops the guest and doesn&apos;t recover it.</dd>
            <dt>Ignored</dt>
            <dd>HA doesn&apos;t manage the guest. Use this while you manage it yourself.</dd>
          </dl>
        )}
      </HelpTopic>
    );
  },

  "cluster.haGroups": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "HA 그룹" : "HA groups"}
        learnMore={[{ href: `${PVE_DOCS.ha}#ha_manager_groups`, text: ko ? "HA 그룹" : "HA groups" }]}
      >
        {ko ? (
          <>
            <p>HA 그룹은 HA 리소스를 실행할 노드와 우선순위를 정의합니다. 최신 Proxmox VE에서는 HA 그룹이 노드 및 리소스 선호도 규칙으로 대체됩니다.</p>
            <dl>
              <dt>제한됨</dt>
              <dd>리소스를 그룹의 노드에서만 실행합니다.</dd>
              <dt>페일백 안 함</dt>
              <dd>우선순위가 더 높은 노드가 돌아와도 리소스를 옮기지 않습니다.</dd>
            </dl>
          </>
        ) : (
          <>
            <p>HA groups define the nodes that run HA resources and their priorities. In current Proxmox VE versions, node and resource affinity rules replace HA groups.</p>
            <dl>
              <dt>Restricted</dt>
              <dd>Resources run only on the nodes in the group.</dd>
              <dt>No failback</dt>
              <dd>Resources don&apos;t move back when a higher-priority node returns.</dd>
            </dl>
          </>
        )}
      </HelpTopic>
    );
  },

  "cluster.haGroups.nodes": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic context={{ t, language }} header={ko ? "노드 및 우선순위" : "Nodes and priority"}>
        {ko ? (
          <>
            <p>노드를 쉼표로 구분하여 입력합니다. 각 노드에 콜론과 숫자로 우선순위를 지정할 수 있습니다(예: pve1:2,pve2:1).</p>
            <p>숫자가 클수록 우선순위가 높습니다. HA는 사용 가능한 노드 중 우선순위가 가장 높은 노드에서 리소스를 실행합니다.</p>
          </>
        ) : (
          <>
            <p>Enter nodes separated by commas. You can give each node a priority with a colon and a number, such as pve1:2,pve2:1.</p>
            <p>Higher numbers mean higher priority. HA runs resources on the available node with the highest priority.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "firewall.rules": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "방화벽 규칙" : "Firewall rules"}
        learnMore={[{ href: PVE_DOCS.firewall, text: ko ? "Proxmox VE 방화벽" : "Proxmox VE firewall" }]}
      >
        {ko ? (
          <>
            <p>데이터센터 규칙은 방화벽이 활성화된 모든 노드에 적용됩니다. 규칙은 위치 순서대로 평가되며 처음 일치하는 규칙이 적용됩니다. 일치하는 규칙이 없으면 방화벽 옵션의 기본 정책이 적용됩니다.</p>
            <h3>작업</h3>
            <dl>
              <dt>위로 이동, 아래로 이동</dt>
              <dd>선택한 규칙의 위치를 바꿉니다.</dd>
              <dt>활성화, 비활성화</dt>
              <dd>규칙을 삭제하지 않고 켜거나 끕니다.</dd>
            </dl>
            <p>원본과 대상에는 IP 주소, CIDR, 별칭 또는 IP 세트(+이름)를 사용할 수 있습니다.</p>
          </>
        ) : (
          <>
            <p>Datacenter rules apply to every node that has the firewall enabled. Rules are evaluated in position order, and the first matching rule applies. When no rule matches, the default policy from the firewall options applies.</p>
            <h3>Actions</h3>
            <dl>
              <dt>Move up, Move down</dt>
              <dd>Changes the position of the selected rule.</dd>
              <dt>Enable, Disable</dt>
              <dd>Turns a rule on or off without deleting it.</dd>
            </dl>
            <p>Source and destination accept IP addresses, CIDR networks, aliases, and IP sets (+name).</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "firewall.rules.macro": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "매크로" : "Macro"}
        learnMore={[{ href: `${PVE_DOCS.firewall}#pve_firewall_rules`, text: ko ? "방화벽 규칙" : "Firewall rules" }]}
      >
        {ko ? (
          <p>매크로는 SSH, HTTPS, Ceph 같은 일반적인 서비스에 필요한 프로토콜과 포트를 미리 정의한 규칙 집합입니다. 매크로를 선택하면 프로토콜과 포트 필드 대신 매크로의 값이 사용됩니다.</p>
        ) : (
          <p>A macro is a predefined set of protocols and ports for a common service, such as SSH, HTTPS, or Ceph. When you choose a macro, its values are used instead of the protocol and port fields.</p>
        )}
      </HelpTopic>
    );
  },

  "firewall.securityGroups": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "보안 그룹" : "Security groups"}
        learnMore={[{ href: `${PVE_DOCS.firewall}#pve_firewall_security_groups`, text: ko ? "보안 그룹" : "Security groups" }]}
      >
        {ko ? (
          <>
            <p>보안 그룹은 재사용 가능한 방화벽 규칙 집합입니다. 데이터센터, 노드, VM, 컨테이너 규칙에 그룹 유형의 규칙을 추가하면 그룹의 모든 규칙이 그 위치에 삽입됩니다.</p>
            <p>그룹 이름을 선택하면 해당 그룹의 규칙을 관리할 수 있습니다.</p>
          </>
        ) : (
          <>
            <p>A security group is a reusable set of firewall rules. When you add a group rule to datacenter, node, VM, or container rules, all rules of the group are inserted at that position.</p>
            <p>Choose a group name to manage the rules in that group.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "firewall.ipSets": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "IP 세트" : "IP sets"}
        learnMore={[{ href: `${PVE_DOCS.firewall}#pve_firewall_ip_sets`, text: ko ? "IP 세트" : "IP sets" }]}
      >
        {ko ? (
          <>
            <p>IP 세트는 주소와 네트워크의 이름 있는 목록입니다. 규칙의 원본이나 대상에 +이름으로 참조합니다.</p>
            <p>제외된 항목은 다른 항목에 포함되더라도 일치 대상에서 빠집니다. 예약된 이름 management, blacklist, ipfilter-net0 등은 특별한 용도로 사용됩니다.</p>
          </>
        ) : (
          <>
            <p>An IP set is a named list of addresses and networks. Rules reference it as +name in the source or destination.</p>
            <p>Excluded entries are removed from the match even if another entry includes them. Reserved names such as management, blacklist, and ipfilter-net0 have special meanings.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "firewall.aliases": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "별칭" : "Aliases"}
        learnMore={[{ href: `${PVE_DOCS.firewall}#pve_firewall_ip_aliases`, text: ko ? "IP 별칭" : "IP aliases" }]}
      >
        {ko ? (
          <p>별칭은 IP 주소나 네트워크에 붙이는 이름입니다. 규칙과 IP 세트에서 주소 대신 별칭을 사용하면 주소가 바뀌어도 별칭만 수정하면 됩니다.</p>
        ) : (
          <p>An alias is a name for an IP address or network. When you use aliases in rules and IP sets instead of addresses, you only need to update the alias when an address changes.</p>
        )}
      </HelpTopic>
    );
  },

  "firewall.options": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "방화벽 옵션" : "Firewall options"}
        learnMore={[{ href: `${PVE_DOCS.firewall}#pve_firewall_cluster_wide_setup`, text: ko ? "클러스터 전체 설정" : "Cluster-wide setup" }]}
      >
        {ko ? (
          <>
            <p>데이터센터 방화벽은 기본적으로 꺼져 있습니다. 켜기 전에 웹 인터페이스(포트 8006)와 SSH 접근을 허용하는 규칙이 있는지 확인하세요.</p>
            <h3>기본 정책</h3>
            <p>입력 정책과 출력 정책은 어떤 규칙과도 일치하지 않는 트래픽에 적용됩니다.</p>
            <p>ebtables는 브리지 트래픽을 필터링합니다. 로그 속도 제한은 방화벽 로그가 기록되는 빈도를 제한합니다.</p>
          </>
        ) : (
          <>
            <p>The datacenter firewall is off by default. Before you turn it on, make sure that your rules allow access to the web interface (port 8006) and SSH.</p>
            <h3>Default policies</h3>
            <p>The input and output policies apply to traffic that no rule matches.</p>
            <p>ebtables filters bridged traffic. The log rate limit controls how often firewall log entries are written.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "firewall.options.logRateLimit": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic context={{ t, language }} header={ko ? "로그 속도 제한" : "Log rate limit"}>
        {ko ? (
          <>
            <p>쉼표로 구분된 속성 목록입니다(예: enable=1,rate=1/second,burst=5).</p>
            <dl>
              <dt>enable</dt>
              <dd>1이면 제한을 적용하고, 0이면 모든 항목을 기록합니다.</dd>
              <dt>rate</dt>
              <dd>단위 시간당 평균 항목 수입니다. second, minute, hour, day를 사용할 수 있습니다.</dd>
              <dt>burst</dt>
              <dd>제한이 적용되기 전에 한 번에 기록할 수 있는 항목 수입니다.</dd>
            </dl>
          </>
        ) : (
          <>
            <p>A comma-separated list of properties, such as enable=1,rate=1/second,burst=5.</p>
            <dl>
              <dt>enable</dt>
              <dd>1 applies the limit. 0 logs every entry.</dd>
              <dt>rate</dt>
              <dd>Average entries per time unit. Use second, minute, hour, or day.</dd>
              <dt>burst</dt>
              <dd>Entries that can be written at once before the limit applies.</dd>
            </dl>
          </>
        )}
      </HelpTopic>
    );
  },

  "logs.tasks": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "작업 기록" : "Task history"}
        learnMore={[{ href: PVE_DOCS.admin, text: ko ? "Proxmox VE 관리 가이드" : "Proxmox VE administration guide" }]}
      >
        {ko ? (
          <>
            <p>작업 기록에는 모든 온라인 노드의 최근 작업이 표시됩니다. 각 노드에서 최대 100개의 작업을 가져옵니다.</p>
            <p>노드, 작업 유형, 대상, 사용자, 상태로 필터링할 수 있습니다. 작업 이름을 선택하거나 작업을 선택한 후 로그 보기를 선택하면 작업 로그가 열립니다.</p>
            <p>시간은 브라우저의 시간대로 표시됩니다.</p>
          </>
        ) : (
          <>
            <p>Task history shows recent tasks from all online nodes. Up to 100 tasks are loaded from each node.</p>
            <p>You can filter by node, task type, object, user, and status. To open the task log, choose the task name, or select a task and choose View log.</p>
            <p>Times are shown in the time zone of your browser.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "logs.syslog": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "시스템 로그" : "System log"}
        learnMore={[{ href: PVE_DOCS.sysadmin, text: ko ? "호스트 시스템 관리" : "Host system administration" }]}
      >
        {ko ? (
          <>
            <p>시스템 로그는 선택한 노드의 systemd 저널을 표시합니다. 한 페이지에 50행씩 표시됩니다.</p>
            <p>시간 범위를 선택하면 해당 기간의 항목만 불러옵니다. 찾기 필드는 현재 페이지의 행만 필터링합니다.</p>
          </>
        ) : (
          <>
            <p>The system log shows the systemd journal of the selected node, 50 lines per page.</p>
            <p>When you choose a time range, only entries from that period are loaded. The find field filters only the lines on the current page.</p>
          </>
        )}
      </HelpTopic>
    );
  },
};

export default topics;
