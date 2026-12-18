import { HelpTopic, PVE_DOCS, type HelpTopics } from "./types";

/** Help topics for the container list and the create container wizard. */
const topics: HelpTopics = {
  "containers.list": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "컨테이너" : "Containers"}
        learnMore={[{ href: PVE_DOCS.pct, text: ko ? "Proxmox 컨테이너 툴킷" : "Proxmox Container Toolkit" }]}
      >
        {ko ? (
          <>
            <p>컨테이너는 호스트의 Linux 커널을 공유하는 LXC 시스템 컨테이너입니다. 가상 머신보다 빠르게 시작되고 리소스를 적게 사용하지만 Linux만 실행할 수 있습니다.</p>
            <h3>작업</h3>
            <dl>
              <dt>연결</dt>
              <dd>실행 중인 컨테이너 하나의 콘솔을 엽니다.</dd>
              <dt>컨테이너 상태</dt>
              <dd>선택한 컨테이너를 시작, 종료, 재부팅 또는 중지합니다. 종료는 컨테이너 안의 서비스를 정상적으로 멈추고, 중지는 모든 프로세스를 즉시 끝냅니다.</dd>
              <dt>작업</dt>
              <dd>컨테이너 하나를 복제, 마이그레이션 또는 템플릿으로 변환하거나, 선택한 컨테이너를 삭제합니다. 템플릿 변환과 삭제는 중지된 컨테이너에서만 할 수 있습니다.</dd>
            </dl>
            <h3>열</h3>
            <p>CPU 사용률은 컨테이너에 할당된 코어를 기준으로 합니다. 메모리와 디스크는 사용량과 전체 크기를 표시합니다. IP 주소는 실행 중인 컨테이너가 보고하는 첫 번째 IPv4 주소입니다.</p>
            <p>기본 설정에서 페이지 크기, 밀도, 표시할 열을 변경할 수 있습니다. 선택한 내용은 이 브라우저에 저장됩니다.</p>
          </>
        ) : (
          <>
            <p>Containers are LXC system containers that share the Linux kernel of the host. They start faster and use fewer resources than virtual machines, but they can only run Linux.</p>
            <h3>Actions</h3>
            <dl>
              <dt>Connect</dt>
              <dd>Opens the console of one running container.</dd>
              <dt>Container state</dt>
              <dd>Starts, shuts down, reboots, or stops the selected containers. Shut down stops the services in the container cleanly. Stop ends all processes immediately.</dd>
              <dt>Actions</dt>
              <dd>Clones, migrates, or converts one container to a template, or deletes the selected containers. You can convert or delete only stopped containers.</dd>
            </dl>
            <h3>Columns</h3>
            <p>CPU usage is relative to the cores assigned to the container. Memory and disk show the used and total size. IP address is the first IPv4 address that a running container reports.</p>
            <p>In the preferences, you can change the page size, density, and visible columns. Your choices are saved in this browser.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "containers.create": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "컨테이너 생성" : "Create container"}
        learnMore={[{ href: PVE_DOCS.pct, text: ko ? "Proxmox 컨테이너 툴킷" : "Proxmox Container Toolkit" }]}
      >
        {ko ? (
          <>
            <p>마법사는 템플릿에서 LXC 컨테이너를 생성합니다. 각 단계에서 다음 항목을 설정합니다.</p>
            <ul>
              <li>이름 및 위치: 호스트 이름, CT ID, 노드, 리소스 풀, root 자격 증명</li>
              <li>템플릿: 루트 파일 시스템의 운영 체제</li>
              <li>리소스: 루트 디스크, CPU 코어, 메모리, 스왑</li>
              <li>네트워크: 브리지와 IPv4 주소</li>
              <li>DNS 및 추가 설정(선택 사항): DNS 서버, 부팅 시 시작, 중첩</li>
            </ul>
            <p>마지막 단계에서 선택한 내용을 검토합니다. 생성은 노드의 작업으로 실행되며 알림에서 진행 상황을 확인할 수 있습니다. 새 컨테이너는 중지된 상태로 생성됩니다.</p>
          </>
        ) : (
          <>
            <p>The wizard creates an LXC container from a template. You set the following in each step:</p>
            <ul>
              <li>Name and location: hostname, CT ID, node, resource pool, and root credentials</li>
              <li>Template: the operating system of the root file system</li>
              <li>Resources: root disk, CPU cores, memory, and swap</li>
              <li>Network: bridge and IPv4 address</li>
              <li>DNS and additional settings (optional): DNS server, start on boot, and nesting</li>
            </ul>
            <p>In the last step, you review your choices. The container is created by a task on the node, and you can follow its progress in the notifications. The new container is stopped until you start it.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "containers.create.general": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "이름 및 위치" : "Name and location"}
        learnMore={[
          { href: PVE_DOCS.pct, text: ko ? "Proxmox 컨테이너 툴킷" : "Proxmox Container Toolkit" },
          { href: PVE_DOCS.pools, text: ko ? "리소스 풀" : "Resource pools" },
        ]}
      >
        {ko ? (
          <dl>
            <dt>호스트 이름</dt>
            <dd>컨테이너 안의 호스트 이름이며 콘솔에서 컨테이너 이름으로 표시됩니다. 유효한 DNS 이름을 사용합니다.</dd>
            <dt>CT ID</dt>
            <dd>클러스터에서 고유한 숫자 ID이며 가상 머신과 컨테이너가 함께 사용합니다. 100~999999999를 사용할 수 있으며 사용 가능한 다음 ID가 입력되어 있습니다.</dd>
            <dt>비특권 컨테이너</dt>
            <dd>컨테이너의 root 사용자를 호스트의 권한 없는 사용자에 매핑합니다. 대부분의 워크로드에 권장합니다.</dd>
            <dt>노드</dt>
            <dd>컨테이너를 실행할 클러스터 노드입니다. 템플릿, 스토리지, 브리지는 이 노드에서 가져옵니다.</dd>
            <dt>리소스 풀</dt>
            <dd>선택 사항입니다. 컨테이너를 풀에 추가하면 관련 리소스를 묶고 권한을 한 번에 부여할 수 있습니다.</dd>
            <dt>비밀번호 및 SSH 공개 키</dt>
            <dd>컨테이너 root 사용자의 자격 증명입니다. 비밀번호, SSH 공개 키 또는 둘 다 입력합니다. 비밀번호는 5자 이상이어야 합니다.</dd>
          </dl>
        ) : (
          <dl>
            <dt>Hostname</dt>
            <dd>The host name inside the container. The console also shows it as the container name. Use a valid DNS name.</dd>
            <dt>CT ID</dt>
            <dd>A unique numeric ID in the cluster, shared by virtual machines and containers. You can use 100 to 999999999. The next free ID is filled in.</dd>
            <dt>Unprivileged container</dt>
            <dd>Maps the root user of the container to an unprivileged user on the host. Recommended for most workloads.</dd>
            <dt>Node</dt>
            <dd>The cluster node that runs the container. Templates, storage, and bridges come from this node.</dd>
            <dt>Resource pool</dt>
            <dd>Optional. Adding the container to a pool groups it with related resources, so you can grant permissions on all of them at once.</dd>
            <dt>Password and SSH public keys</dt>
            <dd>Credentials of the root user in the container. Enter a password, SSH public keys, or both. A password must be at least 5 characters.</dd>
          </dl>
        )}
      </HelpTopic>
    );
  },

  "containers.create.unprivileged": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "비특권 컨테이너" : "Unprivileged containers"}
        learnMore={[{ href: `${PVE_DOCS.pct}#pct_general`, text: ko ? "컨테이너 일반 설정" : "General container settings" }]}
      >
        {ko ? (
          <>
            <p>비특권 컨테이너에서는 컨테이너 안의 root 사용자(UID 0)가 호스트의 권한 없는 UID(기본값 100000)에 매핑됩니다. 공격자가 컨테이너를 벗어나더라도 호스트에서 갖는 권한이 제한됩니다.</p>
            <p>특권 컨테이너는 신뢰할 수 있는 워크로드에만 사용합니다. 예를 들어 컨테이너 안에서 NFS를 마운트하거나 특정 장치에 직접 접근해야 하는 경우입니다.</p>
            <p>생성한 후에는 이 설정을 바로 변경할 수 없습니다. 변경하려면 백업한 다음 다른 설정으로 복원해야 합니다.</p>
          </>
        ) : (
          <>
            <p>In an unprivileged container, the root user (UID 0) inside the container maps to an unprivileged UID on the host (100000 by default). If an attacker escapes the container, they have limited rights on the host.</p>
            <p>Use a privileged container only for trusted workloads, for example when the container must mount NFS shares or needs direct access to certain devices.</p>
            <p>You can&apos;t change this setting directly after creation. To change it, back up the container and restore it with the other setting.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "containers.create.template": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "템플릿" : "Template"}
        learnMore={[{ href: `${PVE_DOCS.pct}#pct_container_images`, text: ko ? "컨테이너 이미지" : "Container images" }]}
      >
        {ko ? (
          <>
            <p>컨테이너 템플릿은 Debian, Ubuntu, Alpine 같은 최소한의 운영 체제 루트 파일 시스템을 담은 아카이브입니다.</p>
            <p>목록에는 선택한 노드에서 컨테이너 템플릿 콘텐츠를 허용하는 스토리지의 템플릿이 스토리지별로 표시됩니다.</p>
            <p>템플릿을 추가하려면 스토리지 페이지에서 업로드하거나, 노드에서 <code>pveam update</code> 후 <code>pveam download</code>로 Proxmox 템플릿을 내려받습니다.</p>
          </>
        ) : (
          <>
            <p>A container template is an archive with a minimal operating system root file system, such as Debian, Ubuntu, or Alpine.</p>
            <p>The list shows the templates in storage on the selected node that allows container templates, grouped by storage.</p>
            <p>To add templates, upload them on the Storage page, or run <code>pveam update</code> and then <code>pveam download</code> on the node to get Proxmox templates.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "containers.create.resources": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "리소스" : "Resources"}
        learnMore={[{ href: `${PVE_DOCS.pct}#pct_settings`, text: ko ? "컨테이너 설정" : "Container settings" }]}
      >
        {ko ? (
          <>
            <dl>
              <dt>루트 디스크</dt>
              <dd>루트 파일 시스템의 스토리지와 크기(GiB)입니다. 노드에서 컨테이너 콘텐츠를 허용하는 스토리지만 표시됩니다.</dd>
              <dt>코어</dt>
              <dd>컨테이너가 동시에 사용할 수 있는 CPU 코어 수를 제한합니다. 컨테이너는 호스트의 CPU를 직접 사용합니다.</dd>
              <dt>메모리 및 스왑</dt>
              <dd>메모리(MiB)는 컨테이너가 사용할 수 있는 최대 메모리입니다. 스왑(MiB)은 호스트에서 추가로 사용할 수 있는 스왑 공간이며 0이면 스왑을 사용하지 않습니다.</dd>
            </dl>
            <p>CPU와 메모리는 나중에 변경할 수 있습니다. 디스크는 늘릴 수 있지만 줄일 수는 없습니다.</p>
          </>
        ) : (
          <>
            <dl>
              <dt>Root disk</dt>
              <dd>The storage and size (GiB) of the root file system. Only storage on the node that allows container content is listed.</dd>
              <dt>Cores</dt>
              <dd>Limits how many CPU cores the container can use at the same time. Containers use the CPUs of the host directly.</dd>
              <dt>Memory and swap</dt>
              <dd>Memory (MiB) is the maximum memory that the container can use. Swap (MiB) is extra swap space on the host. Enter 0 to turn off swap.</dd>
            </dl>
            <p>You can change CPU and memory later. You can grow the disk, but you can&apos;t shrink it.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "containers.create.network": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "네트워크" : "Network"}
        learnMore={[
          { href: `${PVE_DOCS.pct}#pct_container_network`, text: ko ? "컨테이너 네트워크" : "Container network" },
          { href: PVE_DOCS.network, text: ko ? "네트워크 구성" : "Network configuration" },
        ]}
      >
        {ko ? (
          <>
            <p>컨테이너에는 노드의 Linux 브리지(예: <code>vmbr0</code>)에 연결된 가상 네트워크 인터페이스 <code>eth0</code>이 추가됩니다. 이 인터페이스에는 방화벽이 켜집니다.</p>
            <dl>
              <dt>DHCP</dt>
              <dd>브리지 네트워크의 DHCP 서버에서 IPv4 주소를 받습니다.</dd>
              <dt>고정</dt>
              <dd>CIDR 표기법으로 주소와 접두사 길이를 입력합니다(예: <code>192.168.1.100/24</code>). 게이트웨이는 선택 사항입니다.</dd>
            </dl>
            <p>생성한 후 컨테이너 세부 정보에서 인터페이스를 더 추가할 수 있습니다.</p>
          </>
        ) : (
          <>
            <p>The container gets one virtual network interface, <code>eth0</code>, connected to a Linux bridge on the node, such as <code>vmbr0</code>. The firewall is turned on for this interface.</p>
            <dl>
              <dt>DHCP</dt>
              <dd>The container gets its IPv4 address from a DHCP server on the bridge network.</dd>
              <dt>Static</dt>
              <dd>Enter the address and prefix length in CIDR notation, for example <code>192.168.1.100/24</code>. The gateway is optional.</dd>
            </dl>
            <p>After creation, you can add more interfaces in the container details.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "containers.create.additional": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "DNS 및 추가 설정" : "DNS and additional settings"}
        learnMore={[{ href: `${PVE_DOCS.pct}#pct_options`, text: ko ? "컨테이너 옵션" : "Container options" }]}
      >
        {ko ? (
          <dl>
            <dt>DNS 서버</dt>
            <dd>비워 두면 컨테이너가 호스트의 DNS 설정을 사용합니다.</dd>
            <dt>부팅 시 시작</dt>
            <dd>노드가 부팅되면 컨테이너를 자동으로 시작합니다.</dd>
            <dt>중첩</dt>
            <dd>컨테이너 안에서 다른 컨테이너를 실행할 수 있게 합니다. 일부 최신 배포판은 systemd를 올바르게 실행하려면 이 옵션이 필요합니다. 비특권 컨테이너와 함께 사용하는 것이 좋습니다.</dd>
          </dl>
        ) : (
          <dl>
            <dt>DNS server</dt>
            <dd>If you leave it empty, the container uses the DNS settings of the host.</dd>
            <dt>Start on boot</dt>
            <dd>Starts the container automatically when the node boots.</dd>
            <dt>Nesting</dt>
            <dd>Lets the container run other containers. Some newer distributions need it to run systemd correctly. Use it with unprivileged containers.</dd>
          </dl>
        )}
      </HelpTopic>
    );
  },
};

export default topics;
