import { HelpTopic, PVE_DOCS, type HelpTopics } from "./types";

const topics: HelpTopics = {
  "nodes.list": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "노드" : "Nodes"}
        learnMore={[
          { href: PVE_DOCS.sysadmin, text: ko ? "호스트 시스템 관리" : "Host system administration" },
          { href: PVE_DOCS.cluster, text: ko ? "클러스터 관리자" : "Cluster manager" },
        ]}
      >
        {ko ? (
          <>
            <p>노드는 Proxmox VE를 실행하는 물리 서버입니다. 클러스터의 모든 노드는 클러스터 파일 시스템(<code>/etc/pve</code>)을 통해 구성을 공유하고, corosync로 서로의 상태를 확인합니다.</p>
            <h3>열</h3>
            <dl>
              <dt>상태</dt>
              <dd>온라인 노드는 클러스터 통신에 참여하고 있습니다. 오프라인 노드는 꺼져 있거나 클러스터 네트워크에서 연결할 수 없습니다.</dd>
              <dt>CPU, 메모리, 루트 디스크 사용량</dt>
              <dd>노드가 마지막으로 보고한 값입니다. 루트 디스크는 호스트의 루트 파일 시스템이며 게스트 스토리지가 아닙니다.</dd>
              <dt>구독</dt>
              <dd>노드에 등록된 Proxmox VE 구독 수준입니다.</dd>
            </dl>
            <h3>작업</h3>
            <ul>
              <li>노드를 하나 선택하면 셸을 열거나 재부팅 또는 종료할 수 있습니다.</li>
              <li>Wake on LAN은 오프라인 노드에 매직 패킷을 보냅니다. 노드 옵션에 MAC 주소가 설정되어 있고 하드웨어가 이 기능을 지원해야 합니다.</li>
              <li>클러스터 참가는 이 콘솔에 연결된 노드를 기존 클러스터에 추가합니다.</li>
            </ul>
          </>
        ) : (
          <>
            <p>A node is a physical server that runs Proxmox VE. All nodes in a cluster share their configuration through the cluster file system (<code>/etc/pve</code>) and track each other&apos;s state with corosync.</p>
            <h3>Columns</h3>
            <dl>
              <dt>Status</dt>
              <dd>An online node takes part in cluster communication. An offline node is powered off or unreachable on the cluster network.</dd>
              <dt>CPU, memory, and root disk usage</dt>
              <dd>The latest values that the node reported. The root disk is the host&apos;s root file system, not guest storage.</dd>
              <dt>Subscription</dt>
              <dd>The Proxmox VE subscription level registered on the node.</dd>
            </dl>
            <h3>Actions</h3>
            <ul>
              <li>Select one node to open its shell, reboot it, or shut it down.</li>
              <li>Wake on LAN sends a magic packet to offline nodes. The node options must include its MAC address, and the hardware must support it.</li>
              <li>Join cluster adds the node that serves this console to an existing cluster.</li>
            </ul>
          </>
        )}
      </HelpTopic>
    );
  },

  "nodes.joinCluster": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "클러스터 참가" : "Join cluster"}
        learnMore={[{ href: PVE_DOCS.cluster, text: ko ? "클러스터 관리자" : "Cluster manager" }]}
      >
        {ko ? (
          <>
            <p>이 노드를 기존 Proxmox VE 클러스터에 추가합니다. 클러스터에 이미 속한 노드의 Proxmox VE 기본 웹 인터페이스에서 <b>데이터센터 &gt; 클러스터 &gt; 참가 정보</b>를 열어 참가 정보를 복사하세요. 붙여넣으면 피어 주소, 지문, 클러스터 링크가 자동으로 채워집니다. <code>pvecm add</code> 명령과 같은 작업입니다.</p>
            <h3>시작하기 전에</h3>
            <ul>
              <li>참가하는 노드에는 VM이나 컨테이너가 없어야 합니다. 게스트 ID가 클러스터의 게스트와 충돌할 수 있기 때문입니다.</li>
              <li>참가하면 이 노드의 <code>/etc/pve</code> 구성이 클러스터 구성으로 덮어써집니다.</li>
              <li>참가 후에는 노드의 호스트 이름과 클러스터 IP 주소를 바꾸기 어렵습니다.</li>
            </ul>
            <h3>필드</h3>
            <dl>
              <dt>피어 주소와 지문</dt>
              <dd>클러스터 노드의 주소와 인증서 SHA-256 지문입니다. 지문으로 올바른 노드에 연결하는지 확인합니다.</dd>
              <dt>비밀번호</dt>
              <dd>피어 노드의 root 비밀번호입니다.</dd>
              <dt>클러스터 링크</dt>
              <dd>각 corosync 링크 네트워크에서 사용할 이 노드 자신의 주소입니다. 피어 주소를 입력하지 마세요.</dd>
            </dl>
          </>
        ) : (
          <>
            <p>Adds this node to an existing Proxmox VE cluster, like the <code>pvecm add</code> command. In the built-in Proxmox VE web interface of a node that&apos;s already in the cluster, open <b>Datacenter &gt; Cluster &gt; Join Information</b> and copy the join information. When you paste it, the peer address, fingerprint, and cluster links are filled in for you.</p>
            <h3>Before you start</h3>
            <ul>
              <li>The joining node can&apos;t have any VMs or containers, because their IDs could conflict with guests in the cluster.</li>
              <li>Joining replaces this node&apos;s <code>/etc/pve</code> configuration with the cluster configuration.</li>
              <li>After the join, changing the node&apos;s host name or cluster IP address is difficult.</li>
            </ul>
            <h3>Fields</h3>
            <dl>
              <dt>Peer address and fingerprint</dt>
              <dd>The address of a cluster node and the SHA-256 fingerprint of its certificate. The fingerprint confirms that you connect to the right node.</dd>
              <dt>Password</dt>
              <dd>The root password of the peer node.</dd>
              <dt>Cluster links</dt>
              <dd>This node&apos;s own address on each corosync link network. Don&apos;t enter the peer address.</dd>
            </dl>
          </>
        )}
      </HelpTopic>
    );
  },

  "nodes.shell": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "노드 셸" : "Node shell"}
        learnMore={[{ href: PVE_DOCS.sysadmin, text: ko ? "호스트 시스템 관리" : "Host system administration" }]}
      >
        {ko ? (
          <>
            <p>노드의 터미널을 브라우저에서 엽니다. 노드에서 <code>Sys.Console</code> 권한이 필요합니다. root@pam으로 로그인한 경우 root 셸이 열리고, 다른 사용자는 Linux 로그인 프롬프트가 표시됩니다.</p>
            <h3>뷰어</h3>
            <dl>
              <dt>xterm.js</dt>
              <dd>텍스트 터미널입니다. 복사와 붙여넣기, 창 크기 조정을 지원하므로 대부분의 작업에 권장합니다.</dd>
              <dt>noVNC</dt>
              <dd>VNC로 터미널을 표시합니다. xterm.js를 사용할 수 없을 때 사용합니다.</dd>
            </dl>
            <p>페이지를 닫으면 세션이 종료됩니다. 연결이 끊어지면 다시 연결을 선택하세요.</p>
          </>
        ) : (
          <>
            <p>Opens a terminal on the node in your browser. You need the <code>Sys.Console</code> privilege on the node. If you&apos;re logged in as root@pam, a root shell opens. Other users get a Linux login prompt.</p>
            <h3>Viewers</h3>
            <dl>
              <dt>xterm.js</dt>
              <dd>A text terminal with copy and paste and automatic resizing. Recommended for most work.</dd>
              <dt>noVNC</dt>
              <dd>Shows the terminal over VNC. Use it when xterm.js isn&apos;t available.</dd>
            </dl>
            <p>Closing the page ends the session. If the connection drops, choose Reconnect.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "nodeDetail.overview": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "노드 세부 정보" : "Node details"}
        learnMore={[
          { href: PVE_DOCS.sysadmin, text: ko ? "호스트 시스템 관리" : "Host system administration" },
          { href: PVE_DOCS.admin, text: ko ? "Proxmox VE 관리 안내서" : "Proxmox VE administration guide" },
        ]}
      >
        {ko ? (
          <>
            <p>노드 하나의 상태, 성능, 시스템 설정을 확인하고 관리합니다. 세부 정보 컨테이너는 모든 탭에서 항상 표시됩니다.</p>
            <dl>
              <dt>IO 지연</dt>
              <dd>CPU가 디스크 IO를 기다린 시간의 비율입니다. 값이 계속 높으면 스토리지가 병목일 수 있습니다.</dd>
              <dt>로드 평균</dt>
              <dd>지난 1, 5, 15분 동안 실행을 기다린 평균 프로세스 수입니다. CPU 수보다 계속 높으면 노드가 과부하 상태입니다.</dd>
              <dt>루트 디스크 사용량</dt>
              <dd>호스트 루트 파일 시스템의 사용량입니다. 가득 차면 서비스와 로그 기록이 실패할 수 있습니다.</dd>
            </dl>
            <h3>노드 상태</h3>
            <p>재부팅과 종료는 먼저 실행 중인 VM과 컨테이너를 시작 및 종료 순서에 따라 종료합니다. HA가 관리하는 게스트는 클러스터의 HA 종료 정책을 따릅니다.</p>
            <h3>탭</h3>
            <ul>
              <li>모니터링: 성능 차트, 작업 기록, 시스템 로그</li>
              <li>시스템: 서비스, DNS, 시간, hosts 파일, 인증서</li>
              <li>네트워크, 스토리지, 디스크 및 하드웨어, 업데이트, 방화벽</li>
            </ul>
          </>
        ) : (
          <>
            <p>View and manage the state, performance, and system settings of one node. The Details container stays visible on every tab.</p>
            <dl>
              <dt>IO delay</dt>
              <dd>The share of time that the CPU waits for disk IO. A value that stays high points to a storage bottleneck.</dd>
              <dt>Load average</dt>
              <dd>The average number of processes that waited to run over the last 1, 5, and 15 minutes. A value that stays above the number of CPUs means that the node is overloaded.</dd>
              <dt>Root disk usage</dt>
              <dd>Usage of the host&apos;s root file system. When it&apos;s full, services and logging can fail.</dd>
            </dl>
            <h3>Node state</h3>
            <p>Reboot and Shut down first stop the running VMs and containers in their configured startup and shutdown order. HA-managed guests follow the cluster&apos;s HA shutdown policy.</p>
            <h3>Tabs</h3>
            <ul>
              <li>Monitoring: performance charts, task history, and the system log</li>
              <li>System: services, DNS, time, the hosts file, and certificates</li>
              <li>Network, Storage, Disks and hardware, Updates, and Firewall</li>
            </ul>
          </>
        )}
      </HelpTopic>
    );
  },

  "nodeDetail.monitoring": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "모니터링" : "Monitoring"}
        learnMore={[{ href: PVE_DOCS.sysadmin, text: ko ? "호스트 시스템 관리" : "Host system administration" }]}
      >
        {ko ? (
          <>
            <p>성능 차트는 노드가 RRD 데이터베이스에 기록한 평균값을 보여 줍니다. 시간 범위가 길수록 값이 더 넓은 간격으로 평균됩니다.</p>
            <dl>
              <dt>CPU</dt>
              <dd>CPU 사용량과 IO 지연입니다. IO 지연이 높으면 디스크가 요청을 따라가지 못하고 있습니다.</dd>
              <dt>메모리</dt>
              <dd>사용 중인 메모리와 스왑입니다. 스왑 사용이 계속 늘면 메모리가 부족한 상태입니다.</dd>
              <dt>네트워크 트래픽</dt>
              <dd>모든 인터페이스를 합한 초당 수신 및 송신 바이트입니다.</dd>
              <dt>서버 부하</dt>
              <dd>1분 로드 평균입니다.</dd>
            </dl>
            <p>작업 기록에는 이 노드의 최근 작업 50개가, 시스템 로그에는 노드 저널의 최근 500줄이 표시됩니다.</p>
          </>
        ) : (
          <>
            <p>The performance charts show averages that the node records in its RRD database. Longer time ranges average the values over wider intervals.</p>
            <dl>
              <dt>CPU</dt>
              <dd>CPU usage and IO delay. A high IO delay means that the disks can&apos;t keep up with requests.</dd>
              <dt>Memory</dt>
              <dd>Memory and swap in use. Swap usage that keeps growing means that the node is short on memory.</dd>
              <dt>Network traffic</dt>
              <dd>Bytes received and sent per second, summed across all interfaces.</dd>
              <dt>Server load</dt>
              <dd>The 1-minute load average.</dd>
            </dl>
            <p>Task history lists the latest 50 tasks on this node. The system log shows the latest 500 lines of the node&apos;s journal.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "nodeDetail.system": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "시스템" : "System"}
        learnMore={[{ href: PVE_DOCS.sysadmin, text: ko ? "호스트 시스템 관리" : "Host system administration" }]}
      >
        {ko ? (
          <>
            <h3>서비스</h3>
            <p>Proxmox VE가 사용하는 systemd 서비스입니다. 예를 들어 <code>pveproxy</code>는 웹 인터페이스와 API를, <code>pve-cluster</code>는 클러스터 파일 시스템을, <code>corosync</code>는 클러스터 통신을 담당합니다. <code>pveproxy</code>를 다시 시작하면 열린 콘솔 세션이 끊어지고, 클러스터 서비스를 중지하면 노드가 쿼럼을 잃을 수 있습니다.</p>
            <h3>DNS와 시간</h3>
            <p>DNS 설정은 <code>/etc/resolv.conf</code>에 기록됩니다. 클러스터의 모든 노드는 같은 시간대를 쓰고 시간이 동기화되어 있어야 합니다(기본값 chrony).</p>
            <h3>hosts 파일</h3>
            <p>노드의 호스트 이름은 <code>/etc/hosts</code>에서 클러스터 네트워크 IP 주소로 확인되어야 합니다. 잘못 바꾸면 클러스터 통신이 실패할 수 있습니다.</p>
            <h3>인증서</h3>
            <p><code>pve-ssl.pem</code>은 클러스터 인증 기관이 서명한 기본 인증서입니다. 사용자 지정 인증서를 업로드하면 <code>pveproxy-ssl.pem</code>이 대신 사용되고, 삭제하면 기본 인증서로 돌아갑니다.</p>
          </>
        ) : (
          <>
            <h3>Services</h3>
            <p>The systemd services that Proxmox VE uses. For example, <code>pveproxy</code> serves the web interface and API, <code>pve-cluster</code> runs the cluster file system, and <code>corosync</code> handles cluster communication. Restarting <code>pveproxy</code> drops open console sessions, and stopping cluster services can make the node lose quorum.</p>
            <h3>DNS and time</h3>
            <p>DNS settings are written to <code>/etc/resolv.conf</code>. All nodes in a cluster should use the same time zone and keep their clocks synchronized (chrony by default).</p>
            <h3>Hosts file</h3>
            <p>The node&apos;s host name must resolve to its cluster network IP address in <code>/etc/hosts</code>. A wrong entry can break cluster communication.</p>
            <h3>Certificates</h3>
            <p><code>pve-ssl.pem</code> is the default certificate, signed by the cluster certificate authority. When you upload a custom certificate, the node uses <code>pveproxy-ssl.pem</code> instead. Deleting it switches back to the default certificate.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "nodeDetail.network": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "네트워크 인터페이스" : "Network interfaces"}
        learnMore={[{ href: PVE_DOCS.network, text: ko ? "네트워크 구성" : "Network configuration" }]}
      >
        {ko ? (
          <>
            <p>노드의 <code>/etc/network/interfaces</code>에 구성된 인터페이스입니다.</p>
            <dl>
              <dt>Linux 브리지</dt>
              <dd>VM과 컨테이너를 물리 네트워크에 연결하는 가상 스위치입니다(예: <code>vmbr0</code>).</dd>
              <dt>Linux 본드</dt>
              <dd>여러 물리 인터페이스를 묶어 대역폭이나 이중화를 제공합니다.</dd>
              <dt>Linux VLAN</dt>
              <dd>태그가 지정된 VLAN 인터페이스입니다.</dd>
            </dl>
            <p>인터페이스를 만들거나 변경하려면 네트워크 페이지를 사용하세요.</p>
          </>
        ) : (
          <>
            <p>The interfaces configured in the node&apos;s <code>/etc/network/interfaces</code>.</p>
            <dl>
              <dt>Linux bridge</dt>
              <dd>A virtual switch that connects VMs and containers to the physical network, for example <code>vmbr0</code>.</dd>
              <dt>Linux bond</dt>
              <dd>Combines several physical interfaces for bandwidth or redundancy.</dd>
              <dt>Linux VLAN</dt>
              <dd>A tagged VLAN interface.</dd>
            </dl>
            <p>To create or change interfaces, use the Network page.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "nodeDetail.storage": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "노드 스토리지" : "Node storage"}
        learnMore={[{ href: PVE_DOCS.storage, text: ko ? "Proxmox VE 스토리지" : "Proxmox VE storage" }]}
      >
        {ko ? (
          <>
            <p>데이터센터에 정의되어 있고 이 노드에서 사용할 수 있는 스토리지입니다. 사용량은 이 노드에서 본 값입니다.</p>
            <ul>
              <li>공유 스토리지(예: NFS, Ceph RBD)는 모든 노드에서 같은 데이터에 접근하므로 라이브 마이그레이션에 필요합니다.</li>
              <li>로컬 스토리지(예: LVM-thin, ZFS)는 이 노드에서만 접근할 수 있습니다.</li>
              <li>비활성 스토리지는 노드에서 연결하거나 마운트할 수 없는 상태입니다.</li>
            </ul>
            <p>스토리지를 추가하거나 변경하려면 스토리지 페이지를 사용하세요.</p>
          </>
        ) : (
          <>
            <p>Storage that&apos;s defined for the datacenter and available on this node. Usage is shown as this node sees it.</p>
            <ul>
              <li>Shared storage, such as NFS or Ceph RBD, gives every node access to the same data, which live migration needs.</li>
              <li>Local storage, such as LVM-thin or ZFS, is only reachable from this node.</li>
              <li>Inactive storage is storage that the node can&apos;t connect to or mount.</li>
            </ul>
            <p>To add or change storage, use the Storage page.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "nodeDetail.disks": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "디스크 및 하드웨어" : "Disks and hardware"}
        learnMore={[
          { href: PVE_DOCS.sysadmin, text: ko ? "호스트 시스템 관리" : "Host system administration" },
          { href: PVE_DOCS.qm, text: ko ? "QEMU/KVM 가상 머신" : "QEMU/KVM virtual machines" },
        ]}
      >
        {ko ? (
          <>
            <h3>디스크</h3>
            <p>용도 열은 디스크를 LVM, ZFS, 파티션 등 무엇이 사용하는지 보여 줍니다. S.M.A.R.T. 상태와 SSD 마모도는 <code>smartctl</code>에서 가져옵니다.</p>
            <dl>
              <dt>GPT로 초기화</dt>
              <dd>사용하지 않는 디스크에 빈 GPT 파티션 테이블을 만듭니다. 새 디스크를 스토리지로 사용하기 전에 필요할 수 있습니다.</dd>
              <dt>디스크 초기화(wipe)</dt>
              <dd>파티션 테이블과 파일 시스템 서명을 지웁니다. 디스크의 데이터에 더 이상 접근할 수 없습니다. 사용 중인 디스크는 초기화할 수 없습니다.</dd>
            </dl>
            <h3>PCI 및 USB 장치</h3>
            <p>PCI 장치를 VM에 패스스루하려면 IOMMU를 사용하도록 설정해야 합니다. 같은 IOMMU 그룹의 장치는 함께 패스스루해야 합니다. USB 장치는 공급업체 및 제품 ID 또는 포트로 VM에 연결할 수 있습니다.</p>
          </>
        ) : (
          <>
            <h3>Disks</h3>
            <p>The Usage column shows what uses the disk, such as LVM, ZFS, or partitions. S.M.A.R.T. health and SSD wearout come from <code>smartctl</code>.</p>
            <dl>
              <dt>Initialize with GPT</dt>
              <dd>Creates an empty GPT partition table on an unused disk. A new disk can need it before you use it for storage.</dd>
              <dt>Wipe disk</dt>
              <dd>Erases partition tables and file system signatures, so the data on the disk is no longer reachable. You can&apos;t wipe a disk that&apos;s in use.</dd>
            </dl>
            <h3>PCI and USB devices</h3>
            <p>To pass a PCI device through to a VM, IOMMU must be turned on. Devices in the same IOMMU group must be passed through together. You can attach USB devices to VMs by vendor and product ID or by port.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "nodeDetail.updates": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "업데이트" : "Updates"}
        learnMore={[{ href: PVE_DOCS.sysadmin, text: ko ? "패키지 저장소와 업데이트" : "Package repositories and updates" }]}
      >
        {ko ? (
          <>
            <h3>패키지 버전</h3>
            <p>노드에 설치된 주요 Proxmox VE 패키지의 버전입니다. 패키지 데이터베이스 새로 고침은 <code>apt update</code>와 같은 작업을 실행해 사용 가능한 새 버전을 확인합니다.</p>
            <p>업데이트를 설치하려면 노드 셸에서 <code>apt full-upgrade</code>를 실행하세요. <code>apt upgrade</code>는 의존성 변경을 처리하지 않으므로 사용하지 마세요.</p>
            <h3>구독</h3>
            <p>구독 키는 엔터프라이즈 저장소와 기술 지원에 대한 접근을 제공합니다. 키는 노드의 서버 ID와 CPU 소켓 수에 연결됩니다. 구독이 없으면 no-subscription 저장소를 사용할 수 있습니다.</p>
          </>
        ) : (
          <>
            <h3>Package versions</h3>
            <p>The installed versions of the main Proxmox VE packages on the node. Refresh package database runs a task equivalent to <code>apt update</code> to look for new versions.</p>
            <p>To install updates, run <code>apt full-upgrade</code> in the node shell. Don&apos;t use <code>apt upgrade</code>, because it doesn&apos;t handle dependency changes.</p>
            <h3>Subscription</h3>
            <p>A subscription key gives the node access to the enterprise repository and to technical support. The key is bound to the node&apos;s server ID and number of CPU sockets. Without a subscription, you can use the no-subscription repository.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "nodeDetail.firewall": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "노드 방화벽" : "Node firewall"}
        learnMore={[{ href: PVE_DOCS.firewall, text: ko ? "Proxmox VE 방화벽" : "Proxmox VE firewall" }]}
      >
        {ko ? (
          <>
            <p>노드 방화벽 규칙은 호스트 자체로 들어오고 나가는 트래픽에 적용되며, VM과 컨테이너 트래픽에는 적용되지 않습니다. 규칙이 적용되려면 데이터센터 수준에서 방화벽을 사용하도록 설정해야 합니다.</p>
            <ul>
              <li>규칙은 위치 순서대로 평가되고, 처음 일치하는 규칙이 적용됩니다.</li>
              <li>매크로는 SSH, HTTPS 같은 서비스의 미리 정의된 포트와 프로토콜을 사용합니다.</li>
              <li>소스와 대상에는 IP 주소, CIDR, 별칭, IP 세트를 사용할 수 있습니다.</li>
            </ul>
            <p>규칙을 신중하게 테스트하세요. 웹 인터페이스(포트 8006)나 SSH(포트 22) 트래픽을 차단하는 규칙은 노드에 접속하지 못하게 만들 수 있습니다.</p>
          </>
        ) : (
          <>
            <p>Node firewall rules apply to traffic to and from the host itself, not to VM or container traffic. The firewall must be turned on at the datacenter level for these rules to take effect.</p>
            <ul>
              <li>Rules are evaluated in position order, and the first matching rule applies.</li>
              <li>A macro uses the predefined ports and protocols of a service, such as SSH or HTTPS.</li>
              <li>Source and destination accept IP addresses, CIDR ranges, aliases, and IP sets.</li>
            </ul>
            <p>Test rules carefully. A rule that drops web interface (port 8006) or SSH (port 22) traffic can lock you out of the node.</p>
          </>
        )}
      </HelpTopic>
    );
  },
};

export default topics;
