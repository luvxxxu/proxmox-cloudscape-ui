import { HelpTopic, PVE_DOCS, type HelpTopics } from "./types";

const PCT_DOCS = { href: PVE_DOCS.pct, en: "Linux containers", ko: "Linux 컨테이너" };

const topics: HelpTopics = {
  "containerDetail.overview": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "컨테이너 세부 정보" : "Container details"}
        learnMore={[{ href: PVE_DOCS.pct, text: ko ? PCT_DOCS.ko : PCT_DOCS.en }]}
      >
        {ko ? (
          <>
            <p>LXC 컨테이너는 호스트 노드의 커널을 공유하는 경량 Linux 시스템입니다. 이 페이지에서 컨테이너 하나의 상태, 구성 및 관련 리소스를 확인하고 관리합니다.</p>
            <h3>컨테이너 상태</h3>
            <dl>
              <dt>종료</dt>
              <dd>컨테이너에 정상 종료를 요청합니다. 서비스가 깨끗하게 종료됩니다.</dd>
              <dt>중지</dt>
              <dd>컨테이너를 즉시 중지합니다. 저장하지 않은 데이터가 손실될 수 있으므로 종료가 응답하지 않을 때만 사용합니다.</dd>
              <dt>재부팅</dt>
              <dd>컨테이너를 종료한 다음 다시 시작합니다.</dd>
            </dl>
            <h3>작업</h3>
            <ul>
              <li><strong>복제</strong>는 새 CT ID로 사본을 만듭니다.</li>
              <li><strong>마이그레이션</strong>은 컨테이너를 다른 노드로 이동합니다. 컨테이너는 라이브 마이그레이션을 지원하지 않으므로 실행 중인 컨테이너는 재시작 마이그레이션을 사용합니다.</li>
              <li><strong>템플릿으로 변환</strong>은 중지된 컨테이너를 복제 원본으로 사용할 템플릿으로 만듭니다.</li>
              <li><strong>삭제</strong>는 중지되어 있고 보호가 해제된 컨테이너만 가능합니다. 루트 디스크와 마운트 지점 볼륨도 삭제되며 백업은 유지됩니다.</li>
            </ul>
          </>
        ) : (
          <>
            <p>An LXC container is a lightweight Linux system that shares the kernel of its host node. On this page, you view and manage the state, configuration, and related resources of one container.</p>
            <h3>Container state</h3>
            <dl>
              <dt>Shut down</dt>
              <dd>Asks the container to shut down cleanly, so its services stop in order.</dd>
              <dt>Stop</dt>
              <dd>Stops the container immediately. Unsaved data can be lost, so use it only when a shutdown doesn&apos;t respond.</dd>
              <dt>Reboot</dt>
              <dd>Shuts down the container and starts it again.</dd>
            </dl>
            <h3>Actions</h3>
            <ul>
              <li><strong>Clone</strong> creates a copy with a new CT ID.</li>
              <li><strong>Migrate</strong> moves the container to another node. Containers can&apos;t migrate live, so a running container uses a restart migration.</li>
              <li><strong>Convert to template</strong> turns a stopped container into a template that you use as a source for clones.</li>
              <li><strong>Delete</strong> works only when the container is stopped and protection is off. Its root disk and mount point volumes are deleted too. Backups are kept.</li>
            </ul>
          </>
        )}
      </HelpTopic>
    );
  },

  "containerDetail.monitoring": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "모니터링" : "Monitoring"}
        learnMore={[{ href: PVE_DOCS.pct, text: ko ? PCT_DOCS.ko : PCT_DOCS.en }]}
      >
        {ko ? (
          <>
            <p>차트는 Proxmox VE가 수집한 RRD 지표의 평균값을 보여 줍니다. 기간을 길게 선택할수록 각 지점이 더 긴 시간의 평균이 됩니다.</p>
            <dl>
              <dt>CPU 사용률</dt>
              <dd>컨테이너에 할당된 CPU 코어 대비 사용률입니다.</dd>
              <dt>메모리 사용량</dt>
              <dd>사용 중인 메모리와 구성된 메모리 한도입니다.</dd>
              <dt>네트워크 트래픽</dt>
              <dd>모든 인터페이스에서 초당 수신 및 송신한 바이트입니다.</dd>
              <dt>디스크 I/O</dt>
              <dd>초당 읽고 쓴 바이트입니다.</dd>
            </dl>
            <p>작업 기록에는 이 컨테이너에서 최근 실행된 작업이 표시됩니다. 전체 로그는 모니터링 메뉴의 작업 기록에서 확인합니다.</p>
          </>
        ) : (
          <>
            <p>The charts show averages of the RRD metrics that Proxmox VE collects. The longer the time range, the longer the period that each point averages.</p>
            <dl>
              <dt>CPU utilization</dt>
              <dd>Usage relative to the CPU cores assigned to the container.</dd>
              <dt>Memory usage</dt>
              <dd>Memory in use, with the configured memory limit.</dd>
              <dt>Network traffic</dt>
              <dd>Bytes per second received and sent on all interfaces.</dd>
              <dt>Disk I/O</dt>
              <dd>Bytes per second read and written.</dd>
            </dl>
            <p>Task history lists the recent tasks for this container. For full logs, go to Task history in the Monitoring section of the navigation.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "containerDetail.resources": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "리소스" : "Resources"}
        learnMore={[{ href: PVE_DOCS.pct, text: ko ? PCT_DOCS.ko : PCT_DOCS.en }]}
      >
        {ko ? (
          <>
            <dl>
              <dt>CPU 코어</dt>
              <dd>컨테이너에 보이는 CPU 수입니다. 설정하지 않으면 호스트의 모든 코어를 사용할 수 있습니다.</dd>
              <dt>CPU 제한</dt>
              <dd>컨테이너가 사용할 수 있는 총 CPU 시간입니다. 예를 들어 1.5는 코어 1.5개 분량입니다. 0은 제한이 없음을 뜻합니다.</dd>
              <dt>CPU 단위</dt>
              <dd>다른 게스트와 경합할 때의 상대적 가중치입니다.</dd>
              <dt>메모리 및 스왑</dt>
              <dd>MiB 단위의 한도입니다. 변경 사항은 실행 중인 컨테이너에도 바로 적용됩니다.</dd>
            </dl>
            <h3>루트 디스크 및 마운트 지점</h3>
            <p>루트 디스크는 컨테이너의 / 파일 시스템입니다. 마운트 지점은 스토리지 볼륨이나 호스트 디렉터리(바인드 마운트)를 컨테이너 안의 경로에 연결합니다. 루트 디스크는 항상 백업에 포함되며, 볼륨 마운트 지점은 백업 옵션이 켜져 있을 때만 포함됩니다.</p>
          </>
        ) : (
          <>
            <dl>
              <dt>CPU cores</dt>
              <dd>The number of CPUs visible to the container. When it isn&apos;t set, the container can use every host core.</dd>
              <dt>CPU limit</dt>
              <dd>The total CPU time the container can use. For example, 1.5 means one and a half cores. 0 means no limit.</dd>
              <dt>CPU units</dt>
              <dd>The relative weight when the container competes with other guests for CPU time.</dd>
              <dt>Memory and swap</dt>
              <dd>Limits in MiB. Changes also apply right away to a running container.</dd>
            </dl>
            <h3>Root disk and mount points</h3>
            <p>The root disk holds the / file system of the container. Mount points attach a storage volume or a host directory (bind mount) at a path inside the container. The root disk is always included in backups. Volume mount points are included only when their backup option is on.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "containerDetail.network": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "네트워크" : "Network"}
        learnMore={[
          { href: PVE_DOCS.pct, text: ko ? PCT_DOCS.ko : PCT_DOCS.en },
          { href: PVE_DOCS.network, text: ko ? "네트워크 구성" : "Network configuration" },
        ]}
      >
        {ko ? (
          <>
            <p>각 네트워크 인터페이스는 호스트의 Linux 브리지에 연결된 가상 이더넷(veth) 장치입니다.</p>
            <dl>
              <dt>IPv4 및 IPv6 주소</dt>
              <dd>CIDR 형식의 고정 주소이거나 DHCP(IPv6는 SLAAC도 가능)입니다.</dd>
              <dt>방화벽</dt>
              <dd>이 인터페이스에 컨테이너 방화벽 규칙을 적용합니다.</dd>
              <dt>VLAN 태그</dt>
              <dd>VLAN 인식 브리지에서 트래픽에 태그를 지정합니다.</dd>
              <dt>속도 제한</dt>
              <dd>인터페이스의 최대 대역폭(MB/s)입니다.</dd>
            </dl>
            <h3>DNS</h3>
            <p>DNS 서버와 검색 도메인을 비워 두면 컨테이너가 시작될 때 호스트의 설정을 사용합니다.</p>
          </>
        ) : (
          <>
            <p>Each network interface is a virtual Ethernet (veth) device connected to a Linux bridge on the host.</p>
            <dl>
              <dt>IPv4 and IPv6 addresses</dt>
              <dd>A static address in CIDR notation, or DHCP (and SLAAC for IPv6).</dd>
              <dt>Firewall</dt>
              <dd>Applies the container firewall rules to this interface.</dd>
              <dt>VLAN tag</dt>
              <dd>Tags the traffic on a VLAN-aware bridge.</dd>
              <dt>Rate limit</dt>
              <dd>The maximum bandwidth of the interface, in MB/s.</dd>
            </dl>
            <h3>DNS</h3>
            <p>When the DNS servers and search domain are empty, the container uses the settings of the host when it starts.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "containerDetail.options": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "옵션" : "Options"}
        learnMore={[{ href: PVE_DOCS.pct, text: ko ? PCT_DOCS.ko : PCT_DOCS.en }]}
      >
        {ko ? (
          <dl>
            <dt>부팅 시 시작</dt>
            <dd>노드가 시작되면 컨테이너를 자동으로 시작합니다. 시작 순서는 순서와 시작 및 종료 지연을 정합니다.</dd>
            <dt>보호</dt>
            <dd>켜져 있으면 컨테이너와 디스크를 삭제할 수 없습니다.</dd>
            <dt>콘솔 모드</dt>
            <dd>TTY는 컨테이너의 TTY 장치 중 하나에, 콘솔은 /dev/console에 연결합니다. 셸은 로그인 없이 컨테이너 안에서 셸을 실행합니다.</dd>
            <dt>비권한</dt>
            <dd>컨테이너의 root 사용자를 호스트의 권한 없는 사용자에 매핑해 보안을 강화합니다. 생성한 후에는 변경할 수 없습니다.</dd>
            <dt>기능</dt>
            <dd>중첩(nesting), FUSE, keyctl과 같은 추가 커널 기능입니다.</dd>
          </dl>
        ) : (
          <dl>
            <dt>Start at boot</dt>
            <dd>Starts the container automatically when its node starts. The startup order sets the order and the start and shutdown delays.</dd>
            <dt>Protection</dt>
            <dd>While it&apos;s on, the container and its disks can&apos;t be deleted.</dd>
            <dt>Console mode</dt>
            <dd>TTY attaches to one of the container TTY devices, and Console attaches to /dev/console. Shell runs a shell inside the container without a login.</dd>
            <dt>Unprivileged</dt>
            <dd>Maps the root user of the container to an unprivileged user on the host for better isolation. You can&apos;t change it after creation.</dd>
            <dt>Features</dt>
            <dd>Extra kernel features such as nesting, FUSE, and keyctl.</dd>
          </dl>
        )}
      </HelpTopic>
    );
  },

  "containerDetail.snapshots": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "스냅샷" : "Snapshots"}
        learnMore={[{ href: PVE_DOCS.pct, text: ko ? PCT_DOCS.ko : PCT_DOCS.en }]}
      >
        {ko ? (
          <>
            <p>스냅샷은 특정 시점의 컨테이너 구성과 디스크를 저장합니다. 모든 디스크가 ZFS, LVM-thin, Ceph RBD 또는 Btrfs처럼 스냅샷을 지원하는 스토리지에 있어야 합니다.</p>
            <ul>
              <li><strong>롤백</strong>은 컨테이너를 선택한 스냅샷 상태로 되돌립니다. 실행 중인 컨테이너는 롤백 전에 중지되며 이후의 변경 사항은 손실됩니다.</li>
              <li><strong>삭제</strong>는 스냅샷만 제거하며 현재 컨테이너에는 영향을 주지 않습니다.</li>
            </ul>
            <p>스냅샷은 같은 스토리지에 저장되므로 백업을 대신할 수 없습니다.</p>
          </>
        ) : (
          <>
            <p>A snapshot saves the configuration and disks of the container at a point in time. Every disk must be on storage that supports snapshots, such as ZFS, LVM-thin, Ceph RBD, or Btrfs.</p>
            <ul>
              <li><strong>Roll back</strong> returns the container to the selected snapshot. A running container is stopped first, and changes made after the snapshot are lost.</li>
              <li><strong>Delete</strong> removes only the snapshot. The current container isn&apos;t affected.</li>
            </ul>
            <p>Snapshots are stored on the same storage as the container, so they don&apos;t replace backups.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "containerDetail.backups": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "백업" : "Backups"}
        learnMore={[{ href: PVE_DOCS.backup, text: ko ? "백업 및 복원" : "Backup and restore" }]}
      >
        {ko ? (
          <>
            <p>이 목록에는 컨테이너 노드에서 사용할 수 있고 백업 콘텐츠를 허용하는 모든 활성 스토리지의 vzdump 백업이 표시됩니다.</p>
            <p>백업에는 컨테이너 구성, 루트 디스크 및 백업 옵션이 켜진 마운트 지점이 포함됩니다. 백업 작업과 복원은 데이터센터의 백업 페이지에서 관리합니다.</p>
            <p>백업을 삭제하면 스토리지에서 아카이브 파일이 영구적으로 제거됩니다.</p>
          </>
        ) : (
          <>
            <p>This list shows the vzdump backups of the container on every active storage that its node can reach and that allows backup content.</p>
            <p>A backup contains the container configuration, the root disk, and the mount points that have their backup option on. You manage backup jobs and restores on the Backups page of the datacenter.</p>
            <p>Deleting a backup permanently removes the archive file from its storage.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "containerDetail.firewall": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "방화벽" : "Firewall"}
        learnMore={[{ href: PVE_DOCS.firewall, text: ko ? "Proxmox VE 방화벽" : "Proxmox VE firewall" }]}
      >
        {ko ? (
          <>
            <p>컨테이너 방화벽은 데이터센터 방화벽과 이 컨테이너의 방화벽이 모두 켜져 있을 때, 방화벽 옵션이 켜진 네트워크 인터페이스에만 적용됩니다.</p>
            <dl>
              <dt>수신 및 송신 정책</dt>
              <dd>어떤 규칙과도 일치하지 않는 트래픽에 적용되는 기본 작업입니다.</dd>
              <dt>MAC 필터</dt>
              <dd>컨테이너에 속하지 않는 MAC 주소로 보낸 패킷을 차단합니다.</dd>
            </dl>
            <p>규칙은 가장 낮은 위치부터 순서대로 평가되며, 처음 일치하는 규칙의 작업이 적용됩니다.</p>
          </>
        ) : (
          <>
            <p>The container firewall applies only to network interfaces that have their firewall option on, and only while both the datacenter firewall and the firewall of this container are enabled.</p>
            <dl>
              <dt>Inbound and outbound policy</dt>
              <dd>The default action for traffic that doesn&apos;t match any rule.</dd>
              <dt>MAC filter</dt>
              <dd>Drops packets sent from MAC addresses that don&apos;t belong to the container.</dd>
            </dl>
            <p>Rules are evaluated in order, starting from the lowest position. The action of the first matching rule applies.</p>
          </>
        )}
      </HelpTopic>
    );
  },

  "containerDetail.clone": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "복제 모드" : "Clone mode"}
        learnMore={[{ href: PVE_DOCS.pct, text: ko ? PCT_DOCS.ko : PCT_DOCS.en }]}
      >
        {ko ? (
          <dl>
            <dt>전체 복제</dt>
            <dd>모든 디스크를 복사합니다. 복제본은 원본과 완전히 독립적이며 다른 스토리지를 선택할 수 있습니다.</dd>
            <dt>연결된 복제</dt>
            <dd>템플릿의 디스크를 공유하고 변경 사항만 저장합니다. 원본이 템플릿이어야 하며 같은 스토리지에 생성됩니다. 연결된 복제본이 있는 동안에는 템플릿을 삭제할 수 없습니다.</dd>
          </dl>
        ) : (
          <dl>
            <dt>Full clone</dt>
            <dd>Copies every disk. The clone is fully independent of the source, and you can choose a different storage.</dd>
            <dt>Linked clone</dt>
            <dd>Shares the disks of a template and stores only the changes. The source must be a template, and the clone is created on the same storage. You can&apos;t delete the template while linked clones use it.</dd>
          </dl>
        )}
      </HelpTopic>
    );
  },

  "containerDetail.console": ({ t, language }) => {
    const ko = language === "ko";
    return (
      <HelpTopic
        context={{ t, language }}
        header={ko ? "컨테이너 콘솔" : "Container console"}
        learnMore={[{ href: PVE_DOCS.pct, text: ko ? PCT_DOCS.ko : PCT_DOCS.en }]}
      >
        {ko ? (
          <>
            <p>콘솔은 브라우저에서 실행 중인 컨테이너에 연결합니다. 연결은 Proxmox VE 노드를 통해 프록시됩니다.</p>
            <dl>
              <dt>xterm.js</dt>
              <dd>텍스트 터미널입니다. 복사와 붙여넣기를 지원하며 크기가 창에 맞게 조정됩니다.</dd>
              <dt>noVNC</dt>
              <dd>그래픽 콘솔 뷰어입니다.</dd>
            </dl>
            <p>콘솔이 연결되는 대상(TTY, /dev/console 또는 셸)은 옵션 탭의 콘솔 모드에서 정합니다. 연결이 끊어지면 다시 연결을 선택합니다.</p>
          </>
        ) : (
          <>
            <p>The console connects your browser to a running container. The connection is proxied through the Proxmox VE node.</p>
            <dl>
              <dt>xterm.js</dt>
              <dd>A text terminal that supports copy and paste and resizes with the window.</dd>
              <dt>noVNC</dt>
              <dd>A graphical console viewer.</dd>
            </dl>
            <p>The console mode on the Options tab decides what the console attaches to: a TTY, /dev/console, or a shell. If the connection drops, choose Reconnect.</p>
          </>
        )}
      </HelpTopic>
    );
  },
};

export default topics;
