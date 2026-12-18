import type { HelpTopics } from "./types";
import { HelpTopic, PVE_DOCS } from "./types";

const topics: HelpTopics = {
  "vmDetail.overview": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="가상 머신 세부 정보" learnMore={[{ href: PVE_DOCS.qm, text: "QEMU/KVM 가상 머신" }]}>
      <p>QEMU/KVM 가상 머신의 상태, 구성 및 기록을 확인하고 관리합니다.</p>
      <h3>작업</h3>
      <ul>
        <li><strong>연결</strong>은 브라우저에서 VM 콘솔을 엽니다.</li>
        <li><strong>VM 상태</strong>에서 시작, 종료, 재부팅, 일시 중지, 재개, 중지를 선택합니다. 종료는 게스트에 ACPI 종료 요청을 보내고, 중지는 전원을 즉시 끄므로 저장하지 않은 데이터가 손실될 수 있습니다.</li>
        <li><strong>작업</strong>에서 VM을 복제하거나, 다른 노드로 마이그레이션하거나, 템플릿으로 변환하거나, 메모를 편집하거나, 삭제합니다. VM을 삭제하려면 먼저 중지하고 보호를 해제해야 합니다.</li>
      </ul>
      <h3>세부 정보</h3>
      <p>IP 주소는 QEMU 게스트 에이전트에서 가져옵니다. 게스트에 <code>qemu-guest-agent</code>를 설치하여 실행하고, 옵션 탭에서 QEMU 게스트 에이전트를 사용하도록 설정하세요.</p>
      <h3>탭</h3>
      <dl>
        <dt>모니터링</dt><dd>CPU, 메모리, 네트워크, 디스크 I/O 지표와 최근 작업입니다.</dd>
        <dt>하드웨어 및 옵션</dt><dd>장치, 리소스, 부팅 및 Cloud-Init 설정입니다.</dd>
        <dt>스냅샷, 백업, 방화벽</dt><dd>복구 지점과 네트워크 보호 설정입니다.</dd>
      </dl>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="Virtual machine details" learnMore={[{ href: PVE_DOCS.qm, text: "QEMU/KVM virtual machines" }]}>
      <p>View the status, configuration, and history of a QEMU/KVM virtual machine, and manage it.</p>
      <h3>Actions</h3>
      <ul>
        <li><strong>Connect</strong> opens the VM console in your browser.</li>
        <li><strong>VM state</strong> starts, shuts down, reboots, pauses, resumes, or stops the VM. Shut down sends an ACPI shutdown request to the guest. Stop powers the VM off immediately, so unsaved data can be lost.</li>
        <li><strong>Actions</strong> clones the VM, migrates it to another node, converts it to a template, edits its notes, or deletes it. To delete a VM, stop it and turn off protection first.</li>
      </ul>
      <h3>Details</h3>
      <p>IP addresses come from the QEMU guest agent. Install and run <code>qemu-guest-agent</code> in the guest, and turn on the QEMU guest agent option in the Options tab.</p>
      <h3>Tabs</h3>
      <dl>
        <dt>Monitoring</dt><dd>CPU, memory, network, and disk I/O metrics, and recent tasks.</dd>
        <dt>Hardware and Options</dt><dd>Devices, resources, boot, and Cloud-Init settings.</dd>
        <dt>Snapshots, Backups, and Firewall</dt><dd>Recovery points and network protection.</dd>
      </dl>
    </HelpTopic>
  ),

  "vmDetail.console": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="VM 콘솔" learnMore={[{ href: PVE_DOCS.qm, text: "QEMU/KVM 가상 머신" }]}>
      <p>콘솔은 noVNC를 통해 VM 화면을 표시합니다. VM에 직렬 포트(예: <code>serial0: socket</code>)가 있으면 텍스트 콘솔인 xterm.js로 전환할 수 있습니다.</p>
      <p><strong>Ctrl+Alt+Del 보내기</strong>는 Proxmox VE를 통해 키 조합을 보내므로 브라우저나 운영 체제가 키를 가로채지 않습니다.</p>
      <p>연결이 끊어지면 <strong>다시 연결</strong>을 선택하세요. 콘솔 세션은 수명이 짧은 티켓을 사용하므로 다시 연결할 때 새 티켓을 요청합니다.</p>
      <p>콘솔을 사용하려면 VM이 실행 중이어야 하며 VM.Console 권한이 필요합니다.</p>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="VM console" learnMore={[{ href: PVE_DOCS.qm, text: "QEMU/KVM virtual machines" }]}>
      <p>The console shows the VM display through noVNC. If the VM has a serial port, such as <code>serial0: socket</code>, you can switch to xterm.js for a text console.</p>
      <p><strong>Send Ctrl+Alt+Del</strong> sends the key combination through Proxmox VE, so your browser or operating system doesn&apos;t intercept it.</p>
      <p>If the connection drops, choose <strong>Reconnect</strong>. Console sessions use short-lived tickets, so reconnecting requests a new one.</p>
      <p>The VM must be running, and you need the VM.Console privilege.</p>
    </HelpTopic>
  ),

  "vmDetail.hardware": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="하드웨어" learnMore={[{ href: PVE_DOCS.qm, text: "QEMU/KVM 가상 머신" }]}>
      <dl>
        <dt>메모리</dt>
        <dd>벌루닝을 사용하면 게스트가 사용하지 않는 메모리를 호스트에 반환할 수 있으며, 최소 메모리는 항상 보장됩니다.</dd>
        <dt>프로세서</dt>
        <dd>vCPU 수는 소켓 수와 소켓당 코어 수를 곱한 값입니다. 클러스터의 CPU 모델이 서로 다르면 라이브 마이그레이션을 위해 <code>x86-64-v2-AES</code> 같은 일반 CPU 유형을 사용하세요.</dd>
        <dt>디스크</dt>
        <dd>디스크 크기는 늘릴 수만 있고 줄일 수는 없습니다. 크기를 조정한 후 게스트에서 파티션과 파일 시스템을 확장하세요.</dd>
      </dl>
      <p>CPU 및 메모리 변경 사항은 해당 리소스의 핫플러그를 사용하지 않는 한 VM을 다시 시작한 후 적용됩니다.</p>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="Hardware" learnMore={[{ href: PVE_DOCS.qm, text: "QEMU/KVM virtual machines" }]}>
      <dl>
        <dt>Memory</dt>
        <dd>With ballooning, the guest can return unused memory to the host. The minimum memory is always guaranteed.</dd>
        <dt>Processors</dt>
        <dd>The number of vCPUs is sockets multiplied by cores per socket. If the nodes in your cluster have different CPU models, use a generic CPU type such as <code>x86-64-v2-AES</code> so that live migration works.</dd>
        <dt>Disks</dt>
        <dd>You can increase a disk&apos;s size but not decrease it. After you resize a disk, extend the partition and file system inside the guest.</dd>
      </dl>
      <p>CPU and memory changes take effect after the VM restarts, unless hotplug is turned on for them.</p>
    </HelpTopic>
  ),

  "vmDetail.cloudInit": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="Cloud-Init" learnMore={[{ href: PVE_DOCS.qm, text: "QEMU/KVM 가상 머신" }]}>
      <p>Cloud-Init은 부팅 시 게스트의 사용자 계정, 암호, SSH 키, DNS 및 네트워크 설정을 구성합니다.</p>
      <p>설정은 VM에 Cloud-Init 드라이브(예: <code>ide2: local-lvm:cloudinit</code>)가 있고 게스트 이미지에 Cloud-Init이 설치되어 있을 때만 적용됩니다.</p>
      <h3>IP 구성</h3>
      <ul>
        <li><code>ip=dhcp</code>: DHCP로 IPv4 주소를 받습니다.</li>
        <li><code>ip=10.0.0.20/24,gw=10.0.0.1</code>: 고정 주소와 게이트웨이를 설정합니다.</li>
        <li><code>ip6=auto</code>: SLAAC로 IPv6 주소를 받습니다.</li>
      </ul>
      <p>변경 사항은 다음에 VM을 시작할 때 적용됩니다.</p>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="Cloud-Init" learnMore={[{ href: PVE_DOCS.qm, text: "QEMU/KVM virtual machines" }]}>
      <p>Cloud-Init configures the guest at boot: the user account, password, SSH keys, DNS, and network settings.</p>
      <p>The settings apply only when the VM has a Cloud-Init drive, such as <code>ide2: local-lvm:cloudinit</code>, and the guest image includes Cloud-Init.</p>
      <h3>IP configuration</h3>
      <ul>
        <li><code>ip=dhcp</code> gets an IPv4 address from DHCP.</li>
        <li><code>ip=10.0.0.20/24,gw=10.0.0.1</code> sets a static address and gateway.</li>
        <li><code>ip6=auto</code> gets an IPv6 address through SLAAC.</li>
      </ul>
      <p>Changes take effect the next time the VM starts.</p>
    </HelpTopic>
  ),

  "vmDetail.snapshots": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="스냅샷" learnMore={[{ href: PVE_DOCS.qm, text: "QEMU/KVM 가상 머신" }]}>
      <p>스냅샷은 특정 시점의 VM 디스크 상태를 저장합니다. 메모리를 포함하면 실행 중인 상태도 저장되어 롤백 후 VM이 저장 시점부터 이어서 실행됩니다.</p>
      <p>스냅샷에는 LVM-thin, ZFS, Ceph RBD 또는 qcow2 파일처럼 스냅샷을 지원하는 스토리지가 필요합니다.</p>
      <p><strong>롤백</strong>은 현재 상태를 스냅샷으로 대체합니다. 스냅샷 이후의 변경 사항은 손실됩니다.</p>
      <p>스냅샷은 VM 디스크와 같은 스토리지에 저장되므로 백업을 대신할 수 없습니다. 스토리지 장애에 대비하려면 백업을 사용하세요.</p>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="Snapshots" learnMore={[{ href: PVE_DOCS.qm, text: "QEMU/KVM virtual machines" }]}>
      <p>A snapshot saves the state of the VM&apos;s disks at a point in time. If you include memory, the running state is saved too, and the VM continues where it was after a rollback.</p>
      <p>Snapshots need storage that supports them, such as LVM-thin, ZFS, Ceph RBD, or qcow2 files.</p>
      <p><strong>Roll back</strong> replaces the current state with the snapshot. Changes made after the snapshot are lost.</p>
      <p>Snapshots are stored with the VM&apos;s disks, so they don&apos;t replace backups. Use backups to protect against storage failures.</p>
    </HelpTopic>
  ),

  "vmDetail.backups": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="백업" learnMore={[{ href: PVE_DOCS.backup, text: "백업 및 복원" }]}>
      <p>백업은 vzdump로 생성한 VM의 전체 사본이며, 백업 콘텐츠 유형을 사용하는 스토리지에 저장됩니다.</p>
      <p>이 목록에는 VM이 현재 실행되는 노드에서 접근할 수 있는 스토리지의 백업이 표시됩니다. VM을 마이그레이션하면 목록이 바뀔 수 있습니다.</p>
      <p>예약 백업은 데이터센터의 백업 작업에서 구성합니다. 백업을 삭제하면 백업 파일이 영구적으로 삭제됩니다. 보호된 백업은 삭제할 수 없습니다.</p>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="Backups" learnMore={[{ href: PVE_DOCS.backup, text: "Backup and restore" }]}>
      <p>Backups are full copies of the VM that vzdump creates. They&apos;re stored on storage with the Backup content type.</p>
      <p>This list shows backups on storage that the VM&apos;s current node can access. The list can change after you migrate the VM.</p>
      <p>Configure scheduled backups in the datacenter backup jobs. Deleting a backup permanently removes the backup file. You can&apos;t delete protected backups.</p>
    </HelpTopic>
  ),

  "vmDetail.firewall": ({ t, language }) => language === "ko" ? (
    <HelpTopic context={{ t, language }} header="VM 방화벽" learnMore={[{ href: PVE_DOCS.firewall, text: "Proxmox VE 방화벽" }]}>
      <p>VM 방화벽은 방화벽 옵션이 켜진 네트워크 장치(<code>firewall=1</code>)의 트래픽을 필터링합니다.</p>
      <p>규칙은 위치 순서대로 평가되며, 처음 일치하는 규칙이 적용됩니다. 일치하는 규칙이 없는 트래픽에는 입력 정책 또는 출력 정책이 적용됩니다.</p>
      <ul>
        <li>규칙을 적용하려면 데이터센터 방화벽과 이 VM의 방화벽 옵션을 모두 사용하도록 설정해야 합니다.</li>
        <li>보안 그룹 유형의 규칙은 데이터센터 수준에서 정의한 규칙 그룹을 적용합니다.</li>
        <li>입력 정책을 삭제 또는 거부로 설정하기 전에 필요한 트래픽을 허용하는 규칙을 추가하세요.</li>
      </ul>
    </HelpTopic>
  ) : (
    <HelpTopic context={{ t, language }} header="VM firewall" learnMore={[{ href: PVE_DOCS.firewall, text: "Proxmox VE firewall" }]}>
      <p>The VM firewall filters traffic on network devices that have the firewall option turned on (<code>firewall=1</code>).</p>
      <p>Rules are evaluated in position order, and the first matching rule applies. Traffic that no rule matches uses the input or output policy.</p>
      <ul>
        <li>For rules to apply, turn on both the datacenter firewall and this VM&apos;s firewall option.</li>
        <li>Rules of the Security group type apply a group of rules defined at the datacenter level.</li>
        <li>Before you set the input policy to Drop or Reject, add rules that allow the traffic you need.</li>
      </ul>
    </HelpTopic>
  ),
};

export default topics;
